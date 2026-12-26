"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function exitWithProc(proc, label) {
  if (proc.error) {
    console.error(label + " could not start: " + proc.error.message);
    process.exit(1);
  }
  process.exit(Number.isInteger(proc.status) ? proc.status : 1);
}

function buildDockerArgs(cwd) {
  return [
    "run",
    "--rm",
    "-v",
    cwd + ":/workspace",
    "ghcr.io/muadzhdz/nyerast",
    "sh",
    "-c",
    "typst --version && pandoc --version && python3 --version && node --version"
  ];
}

function run(argv = []) {
  for (const arg of argv) {
    if (arg === "-h" || arg === "--help") {
      console.log("Usage: nyerast setup [--docker | --nix]");
      return { exitCode: 0 };
    }
    if (arg !== "--docker" && arg !== "--nix") {
      console.error("Unknown option for setup: " + arg);
      console.error("Usage: nyerast setup [--docker | --nix]");
      return { exitCode: 1 };
    }
  }

  const isWin = process.platform === "win32";
  const packageRoot = path.join(__dirname, "..");

  if (argv.includes("--docker")) {
    console.log("Verifying the Docker environment (ghcr.io/muadzhdz/nyerast)...");
    const proc = spawnSync("docker", buildDockerArgs(process.cwd()), { stdio: "inherit" });
    exitWithProc(proc, "Docker");
    return;
  }

  if (argv.includes("--nix")) {
    const target = path.join(process.cwd(), "flake.nix");
    const template = path.join(packageRoot, "templates", "flake.nix");
    if (!fs.existsSync(template)) {
      console.error("Error: bundled flake template is missing. Reinstall nyerast, or run nyerast setup to install dependencies directly.");
      return { exitCode: 1 };
    }
    if (fs.existsSync(target)) {
      console.log("flake.nix already exists in this project; leaving it unchanged.");
    } else {
      fs.copyFileSync(template, target);
      console.log("Wrote flake.nix to this project.");
    }
    console.log("Next: run `nix develop` here, then `nyerast build`.");
    return { exitCode: 0 };
  }

  if (isWin) {
    const psScript = path.join(packageRoot, "scripts/setup-deps.ps1");
    const proc = spawnSync("powershell", ["-ExecutionPolicy", "Bypass", "-File", psScript], { stdio: "inherit" });
    exitWithProc(proc, "Windows setup");
  } else {
    const shScript = path.join(packageRoot, "scripts/setup-deps.sh");
    const proc = spawnSync("bash", [shScript], { stdio: "inherit" });
    exitWithProc(proc, "Setup");
  }
}

module.exports = { run, buildDockerArgs };
