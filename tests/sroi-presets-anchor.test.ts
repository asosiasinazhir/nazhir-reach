import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { seedDemoData } from '../src/db/seed.js';
import {
  buildCampaignPackageWithGovernance,
  PackageGovernanceAnchorError,
  packageCampaignBrief
} from '../src/campaigns/packager.js';
import {
  getInstitutionalSroiPreset,
  INSTITUTIONAL_SROI_PRESETS,
  validateGovernanceAnchorAttestation
} from '../src/sroi/presets.js';

describe('Institutional SROI 1:4,11 Presets & waqf-governance-anchor-v1 Attestation', () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(':memory:');
    seedDemoData(db, new Date('2026-12-01T10:00:00.000Z'));
  });

  afterEach(() => {
    db.close();
  });

  it('provides amal-produktif-wakaf-air-2026 preset calibrated to 4.11x honest SROI with haircuts', () => {
    const preset = getInstitutionalSroiPreset('amal-produktif-wakaf-air-2026');
    expect(preset).toBeDefined();
    expect(preset?.computedPreview.honestSroiRatio).toBe(4.11);
    expect(preset?.computedPreview.credibilityBand).toBe('CONSERVATIVE_CREDIBLE');
    expect(preset?.computedPreview.haircutPct).toBeGreaterThan(50);
    expect(preset?.computedPreview.honestSroiRatio).toBeLessThan(
      preset!.computedPreview.naiveVanityRatio
    );
    expect(INSTITUTIONAL_SROI_PRESETS.length).toBeGreaterThanOrEqual(3);

    const check = validateGovernanceAnchorAttestation(preset!.sampleGovernanceAnchor);
    expect(check.valid).toBe(true);
    expect(check.errors).toHaveLength(0);
  });

  it('serves GET /api/sroi/presets and supports presetId + overrides on POST /api/sroi/calculate', async () => {
    const app = createApp(db, { port: 8793 });

    const presetsRes = await app.request('/api/sroi/presets');
    expect(presetsRes.status).toBe(200);
    const presetsBody = (await presetsRes.json()) as {
      ok: boolean;
      presets: Array<{ id: string; computedPreview: { honestSroiRatio: number } }>;
    };
    expect(presetsBody.ok).toBe(true);
    const waterPreset = presetsBody.presets.find(
      (p) => p.id === 'amal-produktif-wakaf-air-2026'
    );
    expect(waterPreset?.computedPreview.honestSroiRatio).toBe(4.11);

    const calcPresetRes = await app.request('/api/sroi/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presetId: 'amal-produktif-wakaf-air-2026' })
    });
    expect(calcPresetRes.status).toBe(200);
    const calcPreset = (await calcPresetRes.json()) as {
      presetId: string;
      honestSroiRatio: number;
      sampleGovernanceAnchor: { contract: string };
    };
    expect(calcPreset.presetId).toBe('amal-produktif-wakaf-air-2026');
    expect(calcPreset.honestSroiRatio).toBe(4.11);
    expect(calcPreset.sampleGovernanceAnchor.contract).toBe(
      'waqf-governance-anchor-v1'
    );

    const calcOverrideRes = await app.request('/api/sroi/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        presetId: 'amal-produktif-wakaf-air-2026',
        discountRatePct: 10
      })
    });
    expect(calcOverrideRes.status).toBe(200);
    const calcOverride = (await calcOverrideRes.json()) as {
      discountRatePct: number;
      honestSroiRatio: number;
    };
    expect(calcOverride.discountRatePct).toBe(10);
    expect(calcOverride.honestSroiRatio).toBeLessThan(4.11);

    const badPresetRes = await app.request('/api/sroi/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presetId: 'nonexistent-preset' })
    });
    expect(badPresetRes.status).toBe(400);
  });

  it('validates governanceAnchor in campaign creation, packager, and export endpoints with 422 rejections', async () => {
    const app = createApp(db, { port: 8793 });
    const waterPreset = getInstitutionalSroiPreset('amal-produktif-wakaf-air-2026')!;
    const validAnchor = waterPreset.sampleGovernanceAnchor;

    const baseBrief = {
      title: 'Wakaf Air Bersih Desa Harapan 2026',
      episodeId: 'EP-WATER-411',
      programTheme: 'Akses Air Bersih Produktif PSAK 412',
      akadType: 'wakaf_melalui_uang' as const,
      nazhirName: 'Yayasan Amal Produktif Indonesia',
      stbpnNumber: '3.3.00386',
      lksPwuName: 'Bank Syariah Indonesia (BSI)',
      officialLandingUrl: 'https://amalproduktif.or.id/sroi-air-bersih',
      beneficiarySummary: '500 keluarga penerima manfaat air bersih',
      honestSroiMultiple: 4.11
    };

    // Packager direct check: passes with valid anchor, throws 422 error on bad anchor
    const pkg = buildCampaignPackageWithGovernance('cmp-test-1', {
      ...baseBrief,
      governanceAnchor: validAnchor
    });
    expect(pkg.attested).toBe(true);
    expect(pkg.variants).toHaveLength(10);

    expect(() =>
      packageCampaignBrief('cmp-bad', {
        ...baseBrief,
        governanceAnchor: { ...validAnchor, max_nazhir_share_ratio: 0.12 }
      })
    ).toThrowError(PackageGovernanceAnchorError);

    // POST /api/campaigns with valid governanceAnchor -> 201
    const createOkRes = await app.request('/api/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...baseBrief, governanceAnchor: validAnchor })
    });
    expect(createOkRes.status).toBe(201);
    const created = (await createOkRes.json()) as {
      campaign: { id: string; governanceAnchor: typeof validAnchor | null };
    };
    expect(created.campaign.governanceAnchor?.bundle_id).toBe(validAnchor.bundle_id);

    // Export campaign package with valid attestation -> 200
    const exportOkRes = await app.request(`/api/campaigns/${created.campaign.id}/export`);
    expect(exportOkRes.status).toBe(200);
    const exported = (await exportOkRes.json()) as {
      attested: boolean;
      variants: unknown[];
      governanceAnchor: typeof validAnchor;
    };
    expect(exported.attested).toBe(true);
    expect(exported.variants).toHaveLength(10);
    expect(exported.governanceAnchor.sub_ledger_merkle_root).toBe(
      validAnchor.sub_ledger_merkle_root
    );

    // Tampered cases MUST return 422 on campaign creation, campaign export, and Odoo export
    const invalidAnchors = [
      { ...validAnchor, sub_ledger_merkle_root: 'deadbeef' },
      { ...validAnchor, bundle_digest: '123456' },
      { ...validAnchor, max_nazhir_share_ratio: 0.15 },
      { ...validAnchor, require_full_mdr_subsidy: false },
      { ...validAnchor, contract: 'other-contract', policy_epoch: 0 }
    ];

    for (const badAnchor of invalidAnchors) {
      const badCreateRes = await app.request('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...baseBrief,
          episodeId: `EP-BAD-${Math.random().toString(16).slice(2, 8)}`,
          governanceAnchor: badAnchor
        })
      });
      expect(badCreateRes.status).toBe(422);

      const badExportRes = await app.request(
        `/api/campaigns/${created.campaign.id}/export`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ governanceAnchor: badAnchor })
        }
      );
      expect(badExportRes.status).toBe(422);

      const badOdooRes = await app.request('/api/export/odoo/json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ governanceAnchor: badAnchor })
      });
      expect(badOdooRes.status).toBe(422);
    }

    // Valid Odoo JSON export attestation -> 200
    const okOdooRes = await app.request('/api/export/odoo/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ governanceAnchor: validAnchor })
    });
    expect(okOdooRes.status).toBe(200);
    const okOdoo = (await okOdooRes.json()) as {
      governanceAttested: boolean;
      governanceAnchor: { bundle_digest: string };
    };
    expect(okOdoo.governanceAttested).toBe(true);
    expect(okOdoo.governanceAnchor.bundle_digest).toBe(validAnchor.bundle_digest);
  });

  it('renders Institutional SROI 1 : 4,11 & Governance Attestation Proof in dashboard HTML', async () => {
    const app = createApp(db, { port: 8793 });
    const res = await app.request('/');
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain('Institutional SROI 1 : 4,11 &amp; Governance Attestation Proof');
    expect(html).toContain('waqf-governance-anchor-v1');
    expect(html).toContain('amal-produktif-wakaf-air-2026');
    expect(html).toContain('/api/sroi/presets');
    expect(html).toContain('1 : 4,11');
  });
});
