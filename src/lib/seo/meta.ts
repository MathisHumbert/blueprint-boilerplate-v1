import type { Site } from "../site";
import {
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  SITE_LOCALE,
  THEME_COLOR,
} from "./constants";

export type OgType = "website" | "article" | "profile";

export interface SeoFields {
  title?: string;
  description?: string;
  noIndex?: boolean;
  /** Path under public/ or absolute URL, 1200×630. */
  ogImage?: { src: string; alt?: string };
}

export interface MetaInput {
  seo?: SeoFields;
  site: Site;
  canonical: string;
  ogType: OgType;
  theme?: "light" | "dark";
}

export interface Meta {
  title: string;
  description?: string;
  canonical: string;
  robots: string;
  themeColor: string;
  ogType: OgType;
  ogLocale: string;
  siteName?: string;
  image?: { url: string; alt?: string; width: number; height: number };
  twitterCard: "summary" | "summary_large_image";
  twitterHandle?: string;
  sameAs: string[];
  firstName?: string;
  lastName?: string;
}

const INDEXABLE = [
  "index",
  "follow",
  "max-image-preview:large",
  "max-snippet:-1",
  "max-video-preview:-1",
].join(", ");

export function buildMeta(input: MetaInput): Meta {
  const { seo, site, canonical, ogType, theme } = input;

  const identity = site.identity;

  const title = seo?.title || site.name;
  const description = seo?.description || site.description || undefined;

  const source = seo?.ogImage ?? site.ogImage;
  const image = source
    ? {
        url: new URL(source.src, canonical).href,
        alt: source.alt || title,
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
      }
    : undefined;

  const sameAs = mergeProfiles(identity?.sameAs, site.footer.socials);
  const [firstName, ...rest] = (identity?.name ?? "").trim().split(/\s+/);

  return {
    title,
    description,
    canonical,
    robots: seo?.noIndex ? "noindex, nofollow" : INDEXABLE,
    themeColor: theme === "dark" ? THEME_COLOR.dark : THEME_COLOR.light,
    ogType,
    ogLocale: SITE_LOCALE,
    siteName: identity?.name || site.name,
    image,
    twitterCard: image ? "summary_large_image" : "summary",
    twitterHandle: twitterHandle(sameAs),
    sameAs,
    firstName: ogType === "profile" && rest.length > 0 ? firstName : undefined,
    lastName:
      ogType === "profile" && rest.length > 0 ? rest.join(" ") : undefined,
  };
}

function mergeProfiles(
  sameAs?: string[],
  socials?: { external?: boolean; href: string }[],
): string[] {
  const external = (socials ?? [])
    .filter((link) => link.external && link.href)
    .map((link) => link.href);

  return [...new Set([...(sameAs ?? []), ...external])];
}

function twitterHandle(sameAs: string[]): string | undefined {
  for (const url of sameAs) {
    const match = url.match(
      /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/([^/?#]+)/i,
    );

    if (match?.[1]) return `@${match[1]}`;
  }

  return undefined;
}
