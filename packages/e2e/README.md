# @medplum/e2e

A collection of end-to-end tests to run against Medplum

## Getting started

Before running any tests, you have to install Playwright in your local environment. To do this, run the following command in this directory:

```bash
npm run playwright:install
```

This installs Playwright along with the required Chromium dependency.

## Running the smoke tests

To run the tests, after making sure that both `@medplum/server` and `@medplum/app` are running, run the following command:

```bash
npm run test:smoke
```

## Checking portal sign-in pages

Run `npm run test:signin --workspace @medplum/e2e` from the repository root, or `npm run test:signin` from this directory. The check opens all three `/signin` pages, checks the email and password steps, and leaves the password form unsubmitted. It uses a reserved test email address and needs no credentials. The three apps and their API must be reachable.

The default URLs are `http://localhost:3000` for Admin, `http://localhost:3001` for Patient, and `http://localhost:3002` for Doctor. Set `E2E_ADMIN_URL`, `E2E_PATIENT_URL`, and `E2E_DOCTOR_URL` to run the checks against another environment.

## Writing tests

Aside from writing tests manually, you can also use the Playwright codegen tool to create tests by clicking through scenarios in the actual app.

To use the tool, start both `@medplum/server` and `@medplum/app` locally on the default ports and then run the following command:

```bash
npm run playwright:codegen
```
