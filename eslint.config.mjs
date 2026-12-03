import { config } from "@flex/config/eslint";

export default [
  ...config,
  {
    // scripts/ is not in sonar.sources, so SonarQube S8786 doesn't apply
    files: ["scripts/**/*.ts"],
    rules: {
      "sonarjs/super-linear-regex": "off",
    },
  },
];
