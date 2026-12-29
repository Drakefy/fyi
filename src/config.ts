// SPDX-License-Identifier: AGPL-3.0-only

import avatarImg from "./assets/avatar.webp";

export const SITE_TITLE = "Drake.fyi";
export const SITE_DESCRIPTION = "Drakefy's ramblings at your convenience";
export const SITE_URL = "https://drake.fyi";
export const SITE_LICENSE = "CC BY 4.0";
export const SITE_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";
export const GITHUB_REPO = "https://github.com/Drakefy/fyi";
export const CODE_LICENSE = "AGPL-3.0";
export const CODE_LICENSE_URL = `${GITHUB_REPO}/blob/main/LICENSE`;

export const DISCORD = {
  id: "157787545118179329",
  handle: "@drakefy",
  url: "https://discord.com/users/157787545118179329",
} as const;

export const AUTHOR = {
  name: "Drakefy",
  avatar: avatarImg,
  bio: "Poorly written monitor information at your fingertips",
} as const;
