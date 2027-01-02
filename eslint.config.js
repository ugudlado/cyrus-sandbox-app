import js from "@eslint/js";
import globals from "globals";

export default [
	// Worktrees live in .tmp/worktrees: lint each in its own checkout, not from here.
	{ ignores: [".tmp/"] },
	js.configs.recommended,
	{ rules: { eqeqeq: "error" } },
	{
		files: ["**/*.js"],
		languageOptions: {
			globals: { ...globals.node },
		},
	},
];
