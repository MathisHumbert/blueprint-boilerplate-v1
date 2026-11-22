export interface Link {
  label: string;
  href: string;
  external?: boolean;
}

export interface Site {
  /** Default <title>, and og:site_name. */
  name: string;
  description?: string;
  /** Path under public/, 1200×630. */
  ogImage?: { src: string; alt?: string };
  identity?: {
    entityType: "person" | "organization";
    name: string;
    alternateName?: string;
    jobTitle?: string;
    email?: string;
    /** Absolute URL or a path under public/. */
    logo?: { src: string; width?: number; height?: number };
    sameAs?: string[];
  };
  /** Free-form sections for llms.txt. `expertise`/`services`/`skills` and
   * `awards`/`award`/`recognition` also feed the JSON-LD. */
  aiContent?: {
    summary?: string;
    sections?: { title: string; items: string[] }[];
  };
  showPreloader: boolean;
  nav: Link[];
  footer: {
    heading?: string;
    copyright?: string;
    links: Link[];
    socials: Link[];
  };
}

export const SITE: Site = {
  name: "Astro Creative Boilerplate",
  description: undefined,
  showPreloader: true,
  nav: [],
  footer: {
    links: [],
    socials: [],
  },
};
