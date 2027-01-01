import appsync from "@aws-appsync/eslint-plugin";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

export default [
  {
    languageOptions: {
      parserOptions: {
        project: path.join(root, "tsconfig.resolvers.json"),
        tsconfigRootDir: root,
      },
    },
  },
  appsync.configs.recommended,
];
