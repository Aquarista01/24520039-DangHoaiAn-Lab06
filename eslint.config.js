import tseslint from "typescript-eslint";
export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      ".local/**",
      "tests/fixtures/**",
      "test-results/**",
      "playwright-report/**",
      "coverage/**",
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
      "no-restricted-imports": [
        "error",
        { paths: ["form-data", "gridfs-stream", "multer-gridfs-storage"] },
      ],
    },
  },
];
