import { describe, expect, it } from "vitest";

import en from "../../i18n/messages/en/shell.json";
import fr from "../../i18n/messages/fr/shell.json";
import { sidebarForRole } from "../sidebar";
import type { RoleSlug } from "../roles";

const ROLES: RoleSlug[] = ["admin", "hr-admin", "hr-director", "payroll-manager", "manager", "doctor", "employee"];

const lookup = (messages: unknown, key: string) =>
  key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages);

describe("sidebar labels", () => {
  it("has a French and an English message for every menu entry", () => {
    const keys = ROLES.flatMap((role) =>
      sidebarForRole(role).flatMap((section) => [section.labelKey, ...section.items.map((item) => item.labelKey)]),
    ).filter((key): key is string => Boolean(key));
    for (const [lang, messages] of [["fr", fr], ["en", en]] as const) {
      expect(keys.filter((key) => typeof lookup(messages, key) !== "string"), lang).toEqual([]);
    }
  });
});
