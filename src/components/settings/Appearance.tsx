"use client";
import { themes, useTheme } from "../ThemeToggle";
import { Setting } from "../ui";
import { Choice } from "./Choice";

export function Appearance() {
  const [theme, pick] = useTheme();
  return (
    <Setting title="Appearance" note="Saved in this browser.">
      <Choice
        name="theme"
        label="Theme"
        value={theme}
        options={themes.map(({ id, label, icon }) => ({ value: id, label, icon }))}
        onChange={pick}
      />
    </Setting>
  );
}
