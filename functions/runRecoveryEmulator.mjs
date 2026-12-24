#!/usr/bin/env node

import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const env = { ...process.env };
const androidStudioJdk = "/Applications/Android Studio.app/Contents/jbr/Contents/Home";
if (process.platform === "darwin" && existsSync(`${androidStudioJdk}/bin/java`)) {
  env.JAVA_HOME = androidStudioJdk;
}

const result = spawnSync("firebase", [
  "emulators:exec",
  "--only", "firestore",
  "--project", "demo-snakeball-recovery",
  "node --test test/accountRecovery.emulator.test.js",
], { stdio: "inherit", env });

process.exit(result.status ?? 1);
