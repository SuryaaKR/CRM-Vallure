#!/usr/bin/env node
/**
 * Offline contract tests for CRM↔Projects URL helpers and env var names.
 * Mirrors the rules documented in docs/contracts/KNOWN_WIRING.json and
 * live CRM `projectFolderNaming.ts` (display rewriter + permanent domain).
 *
 *   npm run test:contracts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const wiring = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'docs/contracts/KNOWN_WIRING.json'), 'utf8'),
);

const PROJECTS_BASE_URL = wiring.projects.customDomain;
const LEGACY_HOSTS = wiring.legacyProjectsHosts;

function buildProjectsUrl(projectId) {
  return `${PROJECTS_BASE_URL}/project/${projectId}`;
}

function liveProjectsUrl(url) {
  const text = String(url || '').trim();
  if (!text) return null;
  let next = text;
  for (const host of LEGACY_HOSTS) {
    next = next.replace(new RegExp(`https?://${host}\\.zite\\.so`, 'ig'), PROJECTS_BASE_URL);
  }
  return next.replace(/\/projects\//, '/project/');
}

function liveProjectsText(text) {
  const value = String(text || '');
  if (!value) return value;
  const hostAlt = LEGACY_HOSTS.join('|');
  return value.replace(new RegExp(`https?:\\/\\/(?:${hostAlt})\\.zite\\.so`, 'gi'), PROJECTS_BASE_URL);
}

test('KNOWN_WIRING has required CRM and Projects ids', () => {
  assert.equal(wiring.crm.appId, '9hmamrpcma');
  assert.equal(wiring.crm.workspaceId, 'ae4eaae599e2c4f2');
  assert.equal(wiring.projects.appId, 'snapaewdvp');
  assert.equal(wiring.projects.workspaceId, 'c5b32f890dfebc3f');
  assert.equal(wiring.crm.projectsApi.tableId, 'tnSj1Chj9vf');
  assert.equal(wiring.projects.crmApi.accountsTableId, 'tcoa2BVrUKX');
});

test('new handover Project URL uses projects.valluregroup.com /project/:id', () => {
  const id = '82c2551c-b181-46a3-b4dc-2d5705bab92d';
  assert.equal(buildProjectsUrl(id), `https://projects.valluregroup.com/project/${id}`);
});

test('legacy Projects hosts rewrite to custom domain', () => {
  const id = 'abc-123';
  assert.equal(
    liveProjectsUrl(`https://edwauzm53d.zite.so/project/${id}`),
    `https://projects.valluregroup.com/project/${id}`,
  );
  assert.equal(
    liveProjectsUrl(`https://snapaewdvp.zite.so/project/${id}`),
    `https://projects.valluregroup.com/project/${id}`,
  );
  assert.equal(
    liveProjectsUrl(`https://8xahmasxxj.zite.so/projects/${id}`),
    `https://projects.valluregroup.com/project/${id}`,
  );
});

test('handover log text rewrites embedded legacy URLs', () => {
  const stored = 'Handed Over to Projects · https://edwauzm53d.zite.so/project/abc';
  assert.equal(
    liveProjectsText(stored),
    'Handed Over to Projects · https://projects.valluregroup.com/project/abc',
  );
});

test('CRM and Projects declare expected env var names', () => {
  assert.ok(wiring.crm.envVars.includes('ZITE_PROJECTS_API_KEY'));
  assert.ok(wiring.crm.envVars.includes('ZITE_ONEDRIVE_ACCESS_TOKEN'));
  assert.ok(wiring.projects.envVars.includes('ZITE_CRM_TABLES_API_KEY'));
  assert.ok(wiring.projects.envVars.includes('ZITE_ONEDRIVE_ACCESS_TOKEN'));
});

test('retired hosts listed for hygiene checks', () => {
  assert.ok(wiring.retiredProjectsHostsMustNotBeActiveWriter.includes('edwauzm53d'));
  assert.ok(wiring.retiredProjectsHostsMustNotBeActiveWriter.includes('8xahmasxxj'));
});

test('orphan folder removal metadata present', () => {
  assert.equal(wiring.orphanCrmFoldersRemoved.commit, 'bc967b640a4234d781164b198f89b8918a8a2a26');
  assert.ok(wiring.orphanCrmFoldersRemoved.folders.includes('vallure-crm-v0-5'));
});

test('NEW_APP_CUTOVER and ONBOARDING docs exist and name key secrets', () => {
  const cutover = fs.readFileSync(path.join(ROOT, 'docs/NEW_APP_CUTOVER.md'), 'utf8');
  const onboarding = fs.readFileSync(path.join(ROOT, 'docs/ONBOARDING_DEV.md'), 'utf8');
  assert.match(cutover, /ZITE_PROJECTS_API_KEY/);
  assert.match(cutover, /ZITE_CRM_TABLES_API_KEY/);
  assert.match(cutover, /projects\.valluregroup\.com/);
  assert.match(onboarding, /QA-TEST/);
  assert.match(onboarding, /create_sandbox/);
});
