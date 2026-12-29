# Sandbox trial

Runs a coding agent's sandbox for real on a throwaway GitHub machine: [pi-roam-bwrap](https://github.com/fcatuhe/pi-roam-bwrap) (MIT) at a pinned commit with `plugin.patch`, reached through Pi's own helper `pi-env`, as a service user without rights. This app is the code that goes in and comes out, as git bundles. No login and no secret is used: the one "login" is a made-up word.

`run.sh` sets up the machine (never run it on a real one), `driver.mjs` does the checks. The results are in the run's annotations.

`workflow.yml` starts it: as `.github/workflows/sandbox-trial.yml` on the branch `sandbox-trial`, it runs at every push there.
