"use strict";

const fs = require("fs");
const path = require("path");
const { LEGACY_COMPAT_OUTPUTS, assertTargetDirExists, buildPdfAsync, resolveTargetDir, resolveOutputName } = require("./build");

function shouldIgnoreWatchPath(filePath) {
  if (!filePath) return true;
  const normalized = String(filePath).replace(/\\/g, "/");
  const segments = normalized.split("/");
  if (segments.includes(".git") || segments.includes("tmp") || segments.includes("node_modules")) {
    return true;
  }
  const base = path.basename(normalized);
  if (
    base === "Document.pdf" ||
    base === "Document.docx" ||
    base === "Document.html" ||
    LEGACY_COMPAT_OUTPUTS.includes(base)
  ) {
    return true;
  }
  if (/\.(pdf|docx|html|tmp|bak|swp)$/i.test(base)) {
    return true;
  }
  return false;
}

function collectWatchDirs(targetDir) {
  const watchDirs = [targetDir];
  for (const sub of ["chapters", "gambar", "images"]) {
    const subPath = path.join(targetDir, sub);
    if (fs.existsSync(subPath)) {
      watchDirs.push(subPath);
    }
  }
  return watchDirs;
}

function createWatchScheduler(options = {}) {
  const debounceMs = options.debounceMs !== undefined ? options.debounceMs : 350;
  const buildFn = options.buildFn;
  const onError = options.onError || ((err) => console.error("Watch rebuild failed: " + (err && err.message ? err.message : String(err))));
  let timer = null;
  let building = false;
  let pendingChanged = null;
  let disposed = false;

  const schedule = (changedName) => {
    if (disposed || shouldIgnoreWatchPath(changedName)) return;
    if (building) {
      pendingChanged = changedName;
      return;
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      timer = null;
      if (disposed) return;
      if (building) {
        pendingChanged = changedName;
        return;
      }
      building = true;
      try {
        await Promise.resolve(buildFn(changedName));
      } catch (err) {
        onError(err);
      } finally {
        building = false;
        if (pendingChanged && !disposed) {
          const nextChanged = pendingChanged;
          pendingChanged = null;
          schedule(nextChanged);
        }
      }
    }, debounceMs);
  };

  return {
    trigger: schedule,
    dispose: () => {
      disposed = true;
      pendingChanged = null;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }
  };
}

function runWatch(argv = [], options = {}) {
  const targetArg = argv.find((arg) => !arg.startsWith("-")) || null;
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  assertTargetDirExists(targetDir);
  resolveOutputName(targetDir);
  const debounceMs = options.debounceMs !== undefined ? options.debounceMs : 350;
  const watchDirs = collectWatchDirs(targetDir);
  const watchFn = options.watchFn || fs.watch;
  const onWatchError = options.onWatchError || ((err, dir) => {
    console.error("Watch error on " + dir + ": " + err.message);
  });

  const scheduler = createWatchScheduler({
    debounceMs,
    buildFn: async (changedName) => {
      console.log("Change detected (" + changedName + "). Rebuilding PDF...");
      const res = await buildPdfAsync(targetDir);
      console.log("PDF rebuilt: " + res.outputPath);
    }
  });

  console.log("Watching " + targetDir + " for changes... (Ctrl+C to stop)");
  const watchers = [];
  for (const dir of watchDirs) {
    try {
      const watcher = watchFn(dir, (_eventType, filename) => {
        if (filename) scheduler.trigger(filename);
      });
      if (watcher && typeof watcher.on === "function") {
        watcher.on("error", (err) => onWatchError(err, dir));
      }
      if (watcher) {
        watchers.push(watcher);
      }
    } catch (err) {
      onWatchError(err, dir);
    }
  }

  if (watchDirs.length > 0 && watchers.length === 0) {
    throw new Error("Could not watch any directory in " + targetDir);
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    scheduler.dispose();
    for (const watcher of watchers) {
      if (watcher && typeof watcher.close === "function") {
        watcher.close();
      }
    }
  };

  if (options.registerSignals !== false) {
    const onShutdown = () => {
      cleanup();
      process.exit(0);
    };
    process.once("SIGINT", onShutdown);
    process.once("SIGTERM", onShutdown);
  }

  return { targetDir, watchers, scheduler, cleanup };
}

module.exports = {
  LEGACY_COMPAT_OUTPUTS,
  shouldIgnoreWatchPath,
  collectWatchDirs,
  createWatchScheduler,
  runWatch
};
