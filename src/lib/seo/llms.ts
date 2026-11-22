import type { Site } from "../site";

export function renderLlmsIndex(site: Site, origin: string): string {
  const identity = site.identity;
  const ai = site.aiContent;

  const name = identity?.name || site.name;
  const summary = ai?.summary || site.description;

  const out: string[] = [`# ${name}`];

  if (summary) {
    out.push(`> ${collapse(summary)}`);
  }

  out.push(section("Pages", [link("Home", "/", origin)]));

  for (const custom of ai?.sections ?? []) {
    const items = custom.items.filter(Boolean);

    if (custom.title && items.length) {
      out.push(
        section(
          custom.title,
          items.map((item) => `- ${collapse(item)}`),
        ),
      );
    }
  }

  const contact: string[] = [];

  if (identity?.email) {
    contact.push(`- [Email](mailto:${identity.email})`);
  }

  for (const social of site.footer.socials) {
    if (social.external && social.href) {
      contact.push(`- [${social.label || social.href}](${social.href})`);
    }
  }

  if (contact.length) {
    out.push(section("Contact", contact));
  }

  return `${out.join("\n\n")}\n`;
}

function section(title: string, lines: string[]): string {
  return `## ${collapse(title)}\n\n${lines.join("\n")}`;
}

function link(
  label: string,
  path: string,
  origin: string,
  description?: string,
): string {
  const suffix = description ? `: ${collapse(description)}` : "";

  return `- [${collapse(label)}](${origin}${path})${suffix}`;
}

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
