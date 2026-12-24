//! Live GTA VI community mod catalog integration (PortWatch VI + GitHub Releases).
//! Fetches public catalog metadata from PortWatch VI and installs Windows mod
//! releases (.zip / .asi / .dll / .luau / VISE bundles) safely in one click.

use std::{
    fs::{self, File},
    io::{self, Write},
    path::{Component, Path, PathBuf},
    time::Duration,
};

use anyhow::{Context, Result, bail, ensure};
use serde::{Deserialize, Serialize};
use zip::ZipArchive;

use crate::config::Config;

const CATALOG_SOURCES: &[(&str, u64)] = &[
    ("https://raw.githubusercontent.com/Zehmonk/helium-launcher/main/mods-catalog.json", 10),
    ("https://portwatch-vi.xyz/data/mods.json", 5),
    ("https://raw.githubusercontent.com/4lwayz/portwatch-vi/main/data/mods.json", 12),
];
const USER_AGENT: &str = "Helium-Launcher/2.0.0";
const MAX_DOWNLOAD_BYTES: u64 = 256 * 1024 * 1024;
const MAX_EXTRACT_FILES: usize = 512;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogMod {
    pub id: String,
    pub name: String,
    pub repo: String,
    pub category: String,
    pub description: String,
    pub description_ru: Option<String>,
    pub stars: u64,
    pub likes: u64,
    pub tag: Option<String>,
    pub updated_at: Option<String>,
    pub url: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogResponse {
    pub updated: Option<String>,
    pub total: usize,
    pub mods: Vec<CatalogMod>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallModResult {
    pub repo: String,
    pub mod_name: String,
    pub tag: String,
    pub asset_name: String,
    pub destination: PathBuf,
    pub files_installed: Vec<String>,
}

#[derive(Deserialize)]
struct RawCatalog {
    updated: Option<String>,
    #[serde(default)]
    mods: Vec<RawMod>,
}

#[derive(Deserialize)]
struct RawMod {
    id: String,
    name: String,
    repo: Option<String>,
    category: Option<String>,
    #[serde(default, rename = "descriptionRu")]
    description_ru: Option<String>,
    #[serde(default)]
    likes: Option<u64>,
    #[serde(default)]
    stale: Option<bool>,
    gh: Option<RawGh>,
}

#[derive(Deserialize)]
struct RawGh {
    #[serde(rename = "fullName")]
    full_name: Option<String>,
    description: Option<String>,
    lead: Option<String>,
    #[serde(default)]
    stars: Option<u64>,
    #[serde(rename = "pushedAt")]
    pushed_at: Option<String>,
    #[serde(default)]
    archived: Option<bool>,
    release: Option<RawReleaseMeta>,
}

#[derive(Deserialize)]
struct RawReleaseMeta {
    tag: Option<String>,
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Debug, Clone, Deserialize)]
struct GhAsset {
    name: String,
    size: u64,
    browser_download_url: String,
}

fn async_http_client(timeout_secs: u64) -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .https_only(true)
        .http1_only()
        .user_agent(USER_AGENT)
        .connect_timeout(Duration::from_secs(timeout_secs.min(8)))
        .read_timeout(Duration::from_secs(timeout_secs.min(15)))
        .timeout(Duration::from_secs(timeout_secs))
        .build()
        .context("Creating HTTP client")
}

pub fn validate_repo(repo: &str) -> Result<(&str, &str)> {
    let trimmed = repo.trim();
    let (owner, name) = trimmed
        .split_once('/')
        .context("Invalid repository format (expected owner/name)")?;
    let ok_part = |s: &str| {
        !s.is_empty()
            && s.len() <= 100
            && !s.contains("..")
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
    };
    ensure!(
        ok_part(owner) && ok_part(name) && !name.contains('/'),
        "Invalid GitHub repository: {trimmed}"
    );
    Ok((owner, name))
}

async fn fetch_catalog_bytes() -> Result<Vec<u8>> {
    let mut last_err = None;
    for &(url, secs) in CATALOG_SOURCES {
        let client = match async_http_client(secs) {
            Ok(c) => c,
            Err(e) => {
                last_err = Some(e);
                continue;
            }
        };
        let attempt = async {
            let resp = client
                .get(url)
                .header("Accept", "application/json")
                .header("Accept-Encoding", "identity")
                .send()
                .await
                .with_context(|| format!("Connecting to {url}"))?
                .error_for_status()
                .with_context(|| format!("HTTP error from {url}"))?;
            resp.bytes()
                .await
                .map(|b| b.to_vec())
                .with_context(|| format!("Reading body from {url}"))
        }
        .await;
        match attempt {
            Ok(body) if !body.is_empty() => return Ok(body),
            Ok(_) => last_err = Some(anyhow::anyhow!("Empty response from {url}")),
            Err(err) => last_err = Some(err),
        }
    }
    Err(last_err.unwrap_or_else(|| anyhow::anyhow!("All mod catalog sources failed")))
}

pub async fn fetch_catalog() -> Result<CatalogResponse> {
    let body = fetch_catalog_bytes().await?;
    let raw: RawCatalog =
        serde_json::from_slice(&body).context("Parsing PortWatch VI mod catalog JSON")?;

    let mut mods = Vec::new();
    for item in raw.mods {
        if item.stale.unwrap_or(false) {
            continue;
        }
        let category = item.category.unwrap_or_else(|| "other".into());
        if matches!(category.as_str(), "launchers" | "multiplayer") {
            continue;
        }
        let gh = item.gh;
        if gh.as_ref().and_then(|g| g.archived).unwrap_or(false) {
            continue;
        }
        let repo = item
            .repo
            .or_else(|| gh.as_ref().and_then(|g| g.full_name.clone()))
            .unwrap_or_default();
        if validate_repo(&repo).is_err() {
            continue;
        }
        let tag = gh
            .as_ref()
            .and_then(|g| g.release.as_ref())
            .and_then(|r| r.tag.clone())
            .filter(|t| !t.trim().is_empty());
        if tag.is_none() {
            continue;
        }
        let description = gh
            .as_ref()
            .and_then(|g| {
                g.description
                    .as_deref()
                    .filter(|s| !s.trim().is_empty())
                    .or_else(|| g.lead.as_deref().filter(|s| !s.trim().is_empty()))
            })
            .unwrap_or("")
            .trim()
            .to_owned();
        let description_ru = item
            .description_ru
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
        let stars = gh.as_ref().and_then(|g| g.stars).unwrap_or(0);
        let likes = item.likes.unwrap_or(0);
        let updated_at = gh.as_ref().and_then(|g| g.pushed_at.clone());
        let url = format!("https://github.com/{repo}");
        mods.push(CatalogMod {
            id: item.id,
            name: item.name,
            repo,
            category,
            description,
            description_ru,
            stars,
            likes,
            tag,
            updated_at,
            url,
        });
    }

    mods.sort_by(|a, b| {
        b.stars
            .cmp(&a.stars)
            .then_with(|| b.likes.cmp(&a.likes))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let total = mods.len();
    Ok(CatalogResponse {
        updated: raw.updated,
        total,
        mods,
    })
}

fn score_asset(repo_lower: &str, asset: &GhAsset) -> Option<i32> {
    let lower = asset.name.to_ascii_lowercase();
    if asset.size == 0 || asset.size > MAX_DOWNLOAD_BYTES {
        return None;
    }
    if lower.ends_with(".txt")
        || lower.ends_with(".md")
        || lower.ends_with(".sig")
        || lower.ends_with(".asc")
        || lower.ends_with(".sha256")
        || lower.ends_with(".tar.gz")
        || lower.ends_with(".tgz")
        || lower.ends_with(".deb")
        || lower.ends_with(".rpm")
        || lower.ends_with(".appimage")
        || lower.ends_with(".dmg")
        || lower.ends_with(".pkg")
        || lower.ends_with(".pdb")
        || lower.ends_with(".apk")
        || lower.ends_with(".elf")
        || lower.contains("checksum")
        || lower.contains("sha256")
        || lower.contains("linux")
        || lower.contains("macos")
        || lower.contains("darwin")
        || lower.contains("android")
        || lower.contains("ps5")
        || lower.contains("sdk")
        || lower.contains("source")
        || lower.contains("server")
        || lower.contains("online")
    {
        return None;
    }

    let is_zip = lower.ends_with(".zip");
    let is_direct = lower.ends_with(".asi")
        || lower.ends_with(".dll")
        || lower.ends_with(".luau")
        || lower.ends_with(".lua");
    if !is_zip && !is_direct {
        return None;
    }

    let mut score = if is_zip { 50 } else { 45 };
    if repo_lower == "letilav0/vise" {
        if lower.contains("runner-bundle") && lower.contains("windows") {
            return Some(1000);
        }
        if lower.contains("kelvaroq") {
            return None;
        }
    }
    if lower.contains("larp") || lower.contains("vodka") {
        score += 40;
    }
    if lower.contains("victory") || lower.contains("darner") || lower.contains("kelvaroq") {
        score -= 35;
    }
    if lower.contains("windows") || lower.contains("win64") || lower.contains("x64") {
        score += 20;
    }
    if lower.contains("vise") {
        score += 10;
    }
    Some(score)
}

fn pick_asset<'a>(repo: &str, assets: &'a [GhAsset]) -> Option<&'a GhAsset> {
    let repo_lower = repo.to_ascii_lowercase();
    assets
        .iter()
        .filter_map(|asset| score_asset(&repo_lower, asset).map(|score| (score, asset)))
        .max_by_key(|(score, _)| *score)
        .map(|(_, asset)| asset)
}

fn is_protected_core_file(name_lower: &str) -> bool {
    matches!(
        name_lower,
        "helium.exe"
            | "helium-launcher.exe"
            | "vodka.exe"
            | "vodka-launcher.exe"
            | "sdl3.dll"
            | "d3d12core.dll"
            | "d3d12sdklayers.dll"
            | "nvngx_dlss.dll"
            | "nvngx_dlssd.dll"
            | "nvngx_dlssg.dll"
            | "sl.interposer.dll"
            | "sl.common.dll"
            | "sl.dlss_g.dll"
            | "sl.reflex.dll"
            | "sl.pcl.dll"
            | "dlssg_sm86.dll"
            | "amd_fidelityfx_loader_dx12.dll"
            | "libxess.dll"
            | "libxess_fg.dll"
            | "mfgunlocker.dll"
    )
}

fn sanitize_rel_path(raw: &str) -> Option<PathBuf> {
    let normalized = raw.replace('\\', "/");
    let mut out = PathBuf::new();
    for part in Path::new(&normalized).components() {
        match part {
            Component::Normal(seg) => {
                let s = seg.to_str()?;
                if s.is_empty() || s.contains(':') || s.chars().any(char::is_control) {
                    return None;
                }
                out.push(seg);
            }
            Component::CurDir => {}
            _ => return None,
        }
    }
    if out.as_os_str().is_empty() {
        None
    } else {
        Some(out)
    }
}

fn strip_common_root(paths: &[PathBuf]) -> Option<String> {
    let first = paths.first()?;
    if first.components().count() < 2 {
        return None;
    }
    let root = first.components().next()?.as_os_str().to_str()?.to_owned();
    let root_lower = root.to_ascii_lowercase();
    if matches!(
        root_lower.as_str(),
        "mods" | "vise" | "plugins" | "scripts" | "profiles"
    ) {
        return None;
    }
    if paths.iter().all(|p| {
        p.components().count() >= 2
            && p.components()
                .next()
                .and_then(|c| c.as_os_str().to_str())
                .is_some_and(|s| s.eq_ignore_ascii_case(&root))
    }) {
        Some(root)
    } else {
        None
    }
}

fn route_zip_entry(rel: &Path, is_vise_bundle: bool, vise_present: bool) -> Option<PathBuf> {
    let parts: Vec<String> = rel
        .components()
        .filter_map(|c| c.as_os_str().to_str().map(|s| s.to_owned()))
        .collect();
    if parts.is_empty() {
        return None;
    }
    let file_name = parts.last()?.as_str();
    let file_lower = file_name.to_ascii_lowercase();
    if is_protected_core_file(&file_lower) {
        return None;
    }
    let first_lower = parts[0].to_ascii_lowercase();

    if is_vise_bundle {
        // VISE Runner Bundle places vise_core.dll, xinput1_4.dll, vise.ini, plugins/,
        // scripts/, profiles/, and mods/ directly in the runner directory.
        if parts.len() == 1 {
            if matches!(
                file_lower.as_str(),
                "vise_core.dll"
                    | "xinput1_4.dll"
                    | "vise.ini"
                    | "vise.toml"
                    | ".vise-install-manifest.json"
                    | ".vise-manage-manifest.json"
                    | ".vise-stage-manifest.json"
            ) {
                return Some(PathBuf::from(file_name));
            }
            return None;
        }
        if matches!(
            first_lower.as_str(),
            "plugins" | "scripts" | "profiles" | "mods" | "vise"
        ) {
            return Some(rel.to_path_buf());
        }
        return None;
    }

    if first_lower == "__macosx"
        || matches!(
            file_lower.as_str(),
            "readme.md" | "readme.txt" | "license" | "license.txt" | "license.md" | "changelog.md"
        )
        || file_lower.ends_with(".exe")
        || file_lower.ends_with(".bat")
        || file_lower.ends_with(".cmd")
        || file_lower.ends_with(".ps1")
        || file_lower.ends_with(".sh")
        || file_lower.ends_with(".pdb")
    {
        return None;
    }

    if matches!(first_lower.as_str(), "mods" | "plugins" | "scripts") {
        return Some(rel.to_path_buf());
    }
    // Normalize zips wrapped in vise/plugins/ or vise/scripts/ into runner-root plugins/ or scripts/.
    if first_lower == "vise" && parts.len() >= 2 {
        let second_lower = parts[1].to_ascii_lowercase();
        if matches!(second_lower.as_str(), "plugins" | "scripts") {
            return Some(rel.strip_prefix(&parts[0]).unwrap_or(rel).to_path_buf());
        }
        return Some(rel.to_path_buf());
    }
    if first_lower == "stream" {
        let mut p = PathBuf::from("mods");
        p.push(rel);
        return Some(p);
    }
    if file_lower.ends_with(".luau") || file_lower.ends_with(".lua") {
        let mut p = PathBuf::from("scripts");
        p.push(rel);
        return Some(p);
    }
    if file_lower.ends_with(".asi") && vise_present {
        let mut p = PathBuf::from("plugins");
        p.push(rel);
        return Some(p);
    }
    if file_lower.ends_with(".asi")
        || file_lower.ends_with(".dll")
        || file_lower.ends_with(".ini")
        || file_lower.ends_with(".toml")
        || file_lower.ends_with(".json")
        || file_lower.ends_with(".cfg")
        || file_lower.ends_with(".txt")
        || file_lower.ends_with(".ttf")
        || file_lower.ends_with(".otf")
        || file_lower.ends_with(".rpf")
    {
        let mut p = PathBuf::from("mods");
        p.push(rel);
        return Some(p);
    }
    None
}

fn extract_zip_to_runner(zip_path: &Path, runner_dir: &Path) -> Result<(PathBuf, Vec<String>)> {
    let file = File::open(zip_path).context("Opening downloaded mod archive")?;
    let mut archive = ZipArchive::new(file).context("Reading downloaded ZIP archive")?;
    ensure!(
        archive.len() <= MAX_EXTRACT_FILES,
        "Archive contains too many entries ({})",
        archive.len()
    );

    let mut valid_entries: Vec<(usize, PathBuf)> = Vec::new();
    for i in 0..archive.len() {
        let entry = archive.by_index(i)?;
        if entry.is_dir() {
            continue;
        }
        if let Some(clean) = sanitize_rel_path(entry.name()) {
            valid_entries.push((i, clean));
        }
    }
    ensure!(
        !valid_entries.is_empty(),
        "Archive contained no installable files"
    );

    let all_paths: Vec<PathBuf> = valid_entries.iter().map(|(_, p)| p.clone()).collect();
    let strip_prefix = strip_common_root(&all_paths);

    let stripped: Vec<(usize, PathBuf)> = valid_entries
        .into_iter()
        .map(|(idx, p)| {
            let rel = match &strip_prefix {
                Some(prefix) => p.strip_prefix(prefix).unwrap_or(&p).to_path_buf(),
                None => p,
            };
            (idx, rel)
        })
        .collect();

    let is_vise_bundle = stripped.iter().any(|(_, p)| {
        p.file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|n| n.eq_ignore_ascii_case("vise_core.dll"))
    }) && stripped.iter().any(|(_, p)| {
        p.file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|n| n.eq_ignore_ascii_case("xinput1_4.dll"))
    });
    let vise_present = is_vise_bundle || runner_dir.join("vise_core.dll").is_file();

    let mut installed = Vec::new();
    for (idx, rel) in stripped {
        let Some(target_rel) = route_zip_entry(&rel, is_vise_bundle, vise_present) else {
            continue;
        };
        let target = runner_dir.join(&target_rel);
        // Never overwrite an existing user vise.ini/vise.toml when updating VISE.
        if is_vise_bundle
            && (target_rel == Path::new("vise.ini") || target_rel == Path::new("vise.toml"))
            && target.is_file()
        {
            continue;
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)
                .with_context(|| format!("Creating {}", parent.display()))?;
        }
        let mut entry = archive.by_index(idx)?;
        let mut out =
            File::create(&target).with_context(|| format!("Writing {}", target.display()))?;
        io::copy(&mut entry, &mut out)
            .with_context(|| format!("Extracting {}", target_rel.display()))?;
        installed.push(target_rel.to_string_lossy().replace('\\', "/"));
    }

    ensure!(
        !installed.is_empty(),
        "No compatible GTA VI mod files (.asi, .dll, .luau, mods/, plugins/, scripts/) were found in this release archive"
    );

    let destination = if is_vise_bundle {
        runner_dir.to_path_buf()
    } else if installed.iter().all(|p| p.starts_with("scripts/")) {
        runner_dir.join("scripts")
    } else if installed.iter().all(|p| p.starts_with("plugins/")) {
        runner_dir.join("plugins")
    } else {
        runner_dir.join("mods")
    };
    Ok((destination, installed))
}

pub async fn download_mod_to_temp(
    repo: &str,
) -> Result<(String, String, tempfile::TempDir, PathBuf)> {
    let (owner, name) = validate_repo(repo)?;
    let client = async_http_client(120)?;
    let release_url = format!("https://api.github.com/repos/{owner}/{name}/releases/latest");
    let resp = client
        .get(&release_url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .with_context(|| format!("Fetching latest GitHub release for {owner}/{name}"))?
        .error_for_status()
        .with_context(|| format!("GitHub release lookup failed for {owner}/{name}"))?;
    let body = resp.bytes().await.context("Reading GitHub release JSON")?;
    let release: GhRelease =
        serde_json::from_slice(&body).context("Parsing GitHub release metadata")?;

    let asset = pick_asset(repo, &release.assets).with_context(|| {
        format!(
            "No Windows mod package (.zip/.asi/.dll/.luau) found in release {} of {owner}/{name}",
            release.tag_name
        )
    })?;

    ensure!(
        asset.browser_download_url.starts_with("https://github.com/"),
        "Refusing non-GitHub download URL"
    );

    let mut response = client
        .get(&asset.browser_download_url)
        .send()
        .await
        .with_context(|| format!("Downloading {}", asset.name))?
        .error_for_status()
        .with_context(|| format!("Download failed for {}", asset.name))?;

    let tmp_dir = tempfile::tempdir().context("Creating temporary download directory")?;
    let safe_asset_name = Path::new(&asset.name)
        .file_name()
        .and_then(|n| n.to_str())
        .context("Invalid asset file name")?
        .to_owned();
    let tmp_file = tmp_dir.path().join(&safe_asset_name);

    {
        let mut out = File::create(&tmp_file)?;
        let mut total: u64 = 0;
        while let Some(chunk) = response
            .chunk()
            .await
            .with_context(|| format!("Reading download stream for {safe_asset_name}"))?
        {
            total += chunk.len() as u64;
            ensure!(
                total <= MAX_DOWNLOAD_BYTES,
                "Mod download exceeded 256 MB safety limit"
            );
            out.write_all(&chunk)?;
        }
    }

    Ok((release.tag_name, safe_asset_name, tmp_dir, tmp_file))
}

pub fn apply_downloaded_mod(
    config: &Config,
    repo: &str,
    mod_name: &str,
    tag: String,
    safe_asset_name: String,
    tmp_file: &Path,
) -> Result<InstallModResult> {
    let (owner, name) = validate_repo(repo)?;
    let exe = &config.paths.larp_exe;
    let runner_dir = exe
        .parent()
        .filter(|p| p.is_absolute() && p.is_dir())
        .context("Select the Helium Launcher core in Settings → Launcher → Folders first.")?;

    let lower = safe_asset_name.to_ascii_lowercase();
    let (destination, files_installed) = if lower.ends_with(".zip") {
        extract_zip_to_runner(tmp_file, runner_dir)?
    } else {
        ensure!(
            !is_protected_core_file(&lower),
            "Refusing to overwrite protected core file: {safe_asset_name}"
        );
        let vise_present = runner_dir.join("vise_core.dll").is_file();
        let target_dir = if lower.ends_with(".luau") || lower.ends_with(".lua") {
            runner_dir.join("scripts")
        } else if lower.ends_with(".asi") && vise_present {
            runner_dir.join("plugins")
        } else if lower.ends_with(".asi") || lower.ends_with(".dll") {
            runner_dir.join("mods")
        } else {
            bail!("Unsupported mod asset type: {safe_asset_name}");
        };
        fs::create_dir_all(&target_dir)?;
        let dst = target_dir.join(&safe_asset_name);
        fs::copy(tmp_file, &dst).with_context(|| format!("Installing {}", dst.display()))?;
        let rel = dst
            .strip_prefix(runner_dir)
            .unwrap_or(&dst)
            .to_string_lossy()
            .replace('\\', "/");
        (target_dir, vec![rel])
    };

    Ok(InstallModResult {
        repo: format!("{owner}/{name}"),
        mod_name: mod_name.to_owned(),
        tag,
        asset_name: safe_asset_name,
        destination,
        files_installed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn asset(name: &str) -> GhAsset {
        GhAsset {
            name: name.into(),
            size: 1024,
            browser_download_url: format!("https://github.com/a/b/releases/download/v1/{name}"),
        }
    }

    #[test]
    fn validates_github_repo_slugs() {
        assert!(validate_repo("letilav0/VISE").is_ok());
        assert!(validate_repo("ACDevkit/Kerosene").is_ok());
        assert!(validate_repo("../evil/repo").is_err());
        assert!(validate_repo("owner/repo/extra").is_err());
        assert!(validate_repo("https://github.com/a/b").is_err());
    }

    #[test]
    fn picks_best_windows_asset_for_vise_and_kerosene() {
        let vise_assets = vec![
            asset("SHA256SUMS.txt"),
            asset("VISE-Developer-SDK-0.9.10-windows-x64.zip"),
            asset("VISE-Kelvaroq-0.9.10-windows-x64.zip"),
            asset("VISE-Linux-Runner-Bundle-0.9.10-linux-x64.tar.gz"),
            asset("VISE-Runner-Bundle-0.9.10-windows-x64.zip"),
        ];
        assert_eq!(
            pick_asset("letilav0/VISE", &vise_assets).unwrap().name,
            "VISE-Runner-Bundle-0.9.10-windows-x64.zip"
        );

        let kerosene_assets = vec![
            asset("Kerosene-0.14.5-alpha-SHA256SUMS.txt"),
            asset("Kerosene-0.14.5-alpha-victory-darner.zip"),
            asset("Kerosene-0.14.5-alpha-larp.zip"),
        ];
        assert_eq!(
            pick_asset("ACDevkit/Kerosene", &kerosene_assets)
                .unwrap()
                .name,
            "Kerosene-0.14.5-alpha-larp.zip"
        );

        let nofilter_assets = vec![asset("nofilter.luau")];
        assert_eq!(
            pick_asset("keiranross/nofilter", &nofilter_assets)
                .unwrap()
                .name,
            "nofilter.luau"
        );
    }

    #[test]
    fn routes_entries_safely_and_blocks_zip_slip() {
        assert!(sanitize_rel_path("../helium.exe").is_none());
        assert!(sanitize_rel_path("C:\\Windows\\evil.dll").is_none());
        assert_eq!(
            route_zip_entry(Path::new("nofilter.luau"), false, false),
            Some(PathBuf::from("scripts/nofilter.luau"))
        );
        assert_eq!(
            route_zip_entry(Path::new("trainer.asi"), false, true),
            Some(PathBuf::from("plugins/trainer.asi"))
        );
        assert_eq!(
            route_zip_entry(Path::new("trainer.asi"), false, false),
            Some(PathBuf::from("mods/trainer.asi"))
        );
        assert_eq!(
            route_zip_entry(Path::new("plugins/vise-menu.asi"), true, true),
            Some(PathBuf::from("plugins/vise-menu.asi"))
        );
        assert_eq!(
            route_zip_entry(Path::new("profiles/1.0.2.1.json"), true, true),
            Some(PathBuf::from("profiles/1.0.2.1.json"))
        );
        assert_eq!(
            route_zip_entry(Path::new("SDL3.dll"), false, false),
            None
        );
    }

    #[test]
    #[ignore]
    fn live_portwatch_fetch_works() {
        let resp = tauri::async_runtime::block_on(fetch_catalog()).expect("live fetch_catalog failed");
        println!("LIVE PORTWATCH OK: total={} first={:?}", resp.total, resp.mods.first().map(|m| &m.name));
        assert!(resp.total >= 30, "expected >= 30 mods, got {}", resp.total);
    }
}
