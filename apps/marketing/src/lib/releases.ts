import { GITHUB_REPOSITORY_URL } from "./site";

export const RELEASES_URL = `${GITHUB_REPOSITORY_URL}/releases`;

const LATEST_API_URL = "https://api.github.com/repos/LAG-4/doer/releases/latest";

interface Release {
  tag_name: string;
  html_url: string;
  assets: { name: string; browser_download_url: string }[];
}

export function findInstaller(release: Release, suffix: string): string | undefined {
  return release.assets.find((asset) => asset.name.endsWith(`-${suffix}`))?.browser_download_url;
}

export async function fetchLatestRelease(): Promise<Release> {
  const response = await fetch(LATEST_API_URL);
  if (!response.ok) throw new Error(`Could not read the latest Doer release (${response.status})`);
  const data: Release = await response.json();
  if (!data.tag_name || !data.html_url || !Array.isArray(data.assets)) {
    throw new Error("Doer release is missing download information");
  }
  return data;
}
