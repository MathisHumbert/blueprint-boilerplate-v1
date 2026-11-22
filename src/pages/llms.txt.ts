import type { APIRoute } from "astro";

import { SITE } from "../lib/site";
import { renderLlmsIndex } from "../lib/seo/llms";
import { originOf, textResponse } from "../lib/seo/text-endpoint";

export const GET: APIRoute = ({ site }) =>
  textResponse(renderLlmsIndex(SITE, originOf(site)));
