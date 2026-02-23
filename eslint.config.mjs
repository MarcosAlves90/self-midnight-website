export default [
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "build/**",
      "dist/**",
      "out/**",
      "public/**",
    ],
  },
  {
    extends: ["next/core-web-vitals", "next/typescript"],
    // any custom rules can go here
    rules: {},
  },
];
