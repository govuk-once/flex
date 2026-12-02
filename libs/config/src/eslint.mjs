import js from "@eslint/js";
import json from "@eslint/json";
import markdown from "@eslint/markdown";
import html from "@html-eslint/eslint-plugin";
import vitest from "@vitest/eslint-plugin";
import { readGitignoreFiles } from "eslint-gitignore";
import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import sonarjs from "eslint-plugin-sonarjs";
import unicorn from "eslint-plugin-unicorn";
import { findUpSync } from "find-up";
import globals from "globals";
import tseslint from "typescript-eslint";

const flattenedTsConfigRules = tseslint.configs.strictTypeChecked.reduce(
  (acc, obj) => Object.assign(acc, obj.rules),
  {},
);

// @ts-expect-error
const findUpFileDir = (f) => findUpSync(f)?.slice(0, -f.length);
const gitignoreFiles = readGitignoreFiles({ cwd: findUpFileDir(".gitignore") });

/**
 * @type {import("eslint").Linter.Config[]}
 * */
export const config = [
  {
    ignores: gitignoreFiles,
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: globals.node,
    },
    plugins: {
      "simple-import-sort": simpleImportSort,
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
    },
  },
  {
    files: ["**/*.ts"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      "@typescript-eslint": tseslint.plugin,
      "simple-import-sort": simpleImportSort,
      sonarjs,
      unicorn,
    },
    // @ts-expect-error return type for flattenedTsConfigRules is valid can ignore
    rules: {
      ...js.configs.recommended.rules,
      ...flattenedTsConfigRules,
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-floating-promises": ["error"],
      "@typescript-eslint/prefer-readonly": "warn",
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "sonarjs/no-nested-conditional": "warn",
      "sonarjs/redundant-type-aliases": "warn",
      "sonarjs/regex-complexity": "warn",
      "sonarjs/single-char-in-character-classes": "warn",
      "sonarjs/no-misleading-array-reverse": "warn",
      "sonarjs/no-nested-template-literals": "warn",
      "sonarjs/no-skipped-tests": "warn",
      // Fail locally on regexes SonarQube S8786 would flag
      "sonarjs/super-linear-regex": "error",
      "unicorn/no-useless-promise-resolve-reject": "warn",
      "unicorn/prefer-default-parameters": "warn",
      "unicorn/prefer-export-from": "warn",
      "unicorn/prefer-node-protocol": "warn",
      "unicorn/prefer-string-raw": "warn",
    },
  },
  {
    files: ["**/*.html"],
    plugins: {
      html,
    },
    language: "html/html",
    rules: {
      "no-irregular-whitespace": "off",
    },
  },
  {
    files: ["**/*.json"],
    language: "json/json",
    plugins: {
      json,
    },
    rules: {
      "json/no-duplicate-keys": "error",
    },
  },
  {
    files: ["**/*.md"],
    plugins: {
      markdown,
    },
    language: "markdown/commonmark",
    rules: {
      "markdown/no-html": "error",
    },
  },
  {
    files: ["tests/**", "**/*.test.ts"],
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      "@typescript-eslint/unbound-method": "off",
      "vitest/no-standalone-expect": "off",
      "vitest/no-focused-tests": ["error", { fixable: false }],
      "vitest/valid-expect": "off",
    },
    settings: {
      vitest: { vitestImports: ["@flex/e2e", "@flex/testing"] },
    },
  },
  {
    // Fail locally on tests SonarQube S2699 would flag
    files: ["tests/**/*.ts", "**/*.test.ts"],
    rules: {
      "sonarjs/assertions-in-tests": "error",
    },
  },
  eslintPluginPrettierRecommended,
];
