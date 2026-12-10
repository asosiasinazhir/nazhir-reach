import type {
  GovernanceAnchorAttestation,
  GovernanceAnchorValidationResult,
  SroiInput,
  SroiResult
} from '../types/domain.js';
import { calculateHonestSroi, SroiValidationError } from './calculator.js';

export interface SroiInstitutionalPreset {
  id: string;
  programName: string;
  shortLabel: string;
  category: string;
  institutionName: string;
  location: string;
  methodologyNote: string;
  input: SroiInput;
  computedPreview: SroiResult;
  sampleGovernanceAnchor: GovernanceAnchorAttestation;
}

const HEX_64_PATTERN = /^[0-9a-f]{64}$/;

interface SroiPresetDefinition {
  id: string;
  shortLabel: string;
  category: string;
  institutionName: string;
  location: string;
  methodologyNote: string;
  input: SroiInput;
  sampleGovernanceAnchor: GovernanceAnchorAttestation;
}

const PRESET_DEFINITIONS: readonly SroiPresetDefinition[] = [
  {
    id: 'amal-produktif-wakaf-air-2026',
    shortLabel: 'Wakaf Air Bersih (Amal Produktif 2026 · 1 : 4,11)',
    category: 'PSAK 412 · Hifz al-Ashl',
    institutionName: 'Yayasan Amal Produktif Indonesia (ANI)',
    location: 'Jawa Barat (Desa Kekeringan)',
    methodologyNote:
      'Model Wakaf Air Bersih Amal Produktif 2026 dengan potongan eksplisit Deadweight 20%, Displacement 10%, Attribution 25%, Drop-Off 10%/thn, dan Diskonto 6%/thn -> Honest SROI 4.11x (1 : 4,11).',
    input: {
      programName: 'Wakaf Air Bersih Desa Kekeringan (Model Amal Produktif 2026)',
      totalInvestmentIdr: 250_000_000,
      discountRatePct: 6,
      streams: [
        {
          label: 'Penghematan Biaya Air Bersih & Produktivitas Kesehatan 500 KK',
          beneficiaryCount: 500,
          grossUnitValueIdr: 1_090_000,
          deadweightPct: 20,
          displacementPct: 10,
          attributionPct: 25,
          dropOffPct: 10,
          benefitPeriodYears: 5
        }
      ]
    },
    sampleGovernanceAnchor: {
      contract: 'waqf-governance-anchor-v1',
      bundle_id: 'gov-1-411water26',
      node_id: 'node-a',
      policy_epoch: 1,
      max_nazhir_share_ratio: 0.1,
      require_full_mdr_subsidy: true,
      sub_ledger_merkle_root: '2e1cfa82b035c26cbbbdae632cea070514eb8b773f616aaeaf668e2f0be8f10d',
      bundle_digest: '32b096fec2755d219e635723e83fa9a289e822236559004eeaa6754dc02b5825'
    }
  },
  {
    id: 'wakaf-sumur-pertanian-garut',
    shortLabel: 'Wakaf Sumur Bor & Irigasi Garut (1 : 3,32)',
    category: 'PSAK 412 · Ketahanan Pangan',
    institutionName: 'Yayasan Amal Produktif Indonesia (ANI)',
    location: 'Garut, Jawa Barat',
    methodologyNote:
      'Program irigasi tetes hortikultura petani kecil Garut dengan durasi manfaat 3 tahun dan haircut konservatif.',
    input: {
      programName: 'Wakaf Sumur Bor & Irigasi Tetes Garut',
      totalInvestmentIdr: 300_000_000,
      discountRatePct: 6,
      streams: [
        {
          label: 'Kenaikan Hasil Panen Petani',
          beneficiaryCount: 320,
          grossUnitValueIdr: 2_500_000,
          deadweightPct: 20,
          displacementPct: 10,
          attributionPct: 25,
          dropOffPct: 15,
          benefitPeriodYears: 3
        }
      ]
    },
    sampleGovernanceAnchor: {
      contract: 'waqf-governance-anchor-v1',
      bundle_id: 'gov-1-332garut26',
      node_id: 'node-a',
      policy_epoch: 1,
      max_nazhir_share_ratio: 0.1,
      require_full_mdr_subsidy: true,
      sub_ledger_merkle_root: '0297e5cfd9bd9c73a9935e749ae749d131ad3c5e0163bd562d3dc5d083b12fbc',
      bundle_digest: 'e81e0b7d6a89f32e8b27c0353a05991aefd0b9a9422d259920aebde38790b29a'
    }
  },
  {
    id: 'zakat-pemberdayaan-umkm-syariah',
    shortLabel: 'ZIS De-Risking UMKM Kuliner Halal (PSAK 109)',
    category: 'PSAK 109 · Layer 1 De-Risking',
    institutionName: 'LAZ Mitra Dampak Nasional',
    location: 'Bandung Raya',
    methodologyNote:
      'Modal kerja bergulir Qardhul Hasan untuk 150 pelaku UMKM mustahik dengan pendampingan pembukuan.',
    input: {
      programName: 'ZIS De-Risking UMKM Kuliner Halal Mustahik',
      totalInvestmentIdr: 180_000_000,
      discountRatePct: 6,
      streams: [
        {
          label: 'Kenaikan Laba Bersih Usaha Mustahik',
          beneficiaryCount: 150,
          grossUnitValueIdr: 2_400_000,
          deadweightPct: 25,
          displacementPct: 10,
          attributionPct: 30,
          dropOffPct: 15,
          benefitPeriodYears: 3
        }
      ]
    },
    sampleGovernanceAnchor: {
      contract: 'waqf-governance-anchor-v1',
      bundle_id: 'gov-1-umkm109',
      node_id: 'node-b',
      policy_epoch: 1,
      max_nazhir_share_ratio: 0.08,
      require_full_mdr_subsidy: true,
      sub_ledger_merkle_root: '37bca5d6654f9fe1c73f1ce4b00743ed39dc6d9268c2503b10813b9423467a96',
      bundle_digest: '2e1cfa82b035c26cbbbdae632cea070514eb8b773f616aaeaf668e2f0be8f10d'
    }
  }
];

export const INSTITUTIONAL_SROI_PRESETS: readonly SroiInstitutionalPreset[] =
  PRESET_DEFINITIONS.map((def) => ({
    id: def.id,
    programName: def.input.programName ?? def.shortLabel,
    shortLabel: def.shortLabel,
    category: def.category,
    institutionName: def.institutionName,
    location: def.location,
    methodologyNote: def.methodologyNote,
    input: def.input,
    computedPreview: calculateHonestSroi(def.input),
    sampleGovernanceAnchor: def.sampleGovernanceAnchor
  }));

export function getInstitutionalSroiPreset(
  presetId: string
): SroiInstitutionalPreset | undefined {
  return INSTITUTIONAL_SROI_PRESETS.find((preset) => preset.id === presetId);
}

/**
 * Merge an institutional preset with optional caller overrides cleanly for /api/sroi/calculate.
 */
export function resolveSroiInputWithPreset(
  rawBody: Partial<SroiInput> & { presetId?: string }
): SroiInput {
  if (!rawBody.presetId) {
    return rawBody as SroiInput;
  }

  const preset = getInstitutionalSroiPreset(rawBody.presetId);
  if (!preset) {
    throw new SroiValidationError(
      `Preset SROI '${rawBody.presetId}' tidak ditemukan. Tersedia: ${INSTITUTIONAL_SROI_PRESETS.map((p) => p.id).join(', ')}`
    );
  }

  return {
    programName: rawBody.programName ?? preset.input.programName,
    totalInvestmentIdr:
      rawBody.totalInvestmentIdr ?? preset.input.totalInvestmentIdr,
    discountRatePct: rawBody.discountRatePct ?? preset.input.discountRatePct,
    streams:
      Array.isArray(rawBody.streams) && rawBody.streams.length > 0
        ? rawBody.streams
        : preset.input.streams
  };
}

/**
 * Deterministically validate a waqf-governance-anchor-v1 attestation against UU 41/2004 and PSAK 412 invariants.
 */
export function validateGovernanceAnchorAttestation(
  raw: unknown
): GovernanceAnchorValidationResult {
  const errors: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      errors: ['governanceAnchor harus berupa objek JSON waqf-governance-anchor-v1.']
    };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.contract !== 'waqf-governance-anchor-v1') {
    errors.push(
      `contract harus 'waqf-governance-anchor-v1' (diterima: ${String(obj.contract ?? 'kosong')}).`
    );
  }

  if (
    typeof obj.sub_ledger_merkle_root !== 'string' ||
    !HEX_64_PATTERN.test(obj.sub_ledger_merkle_root)
  ) {
    errors.push(
      'sub_ledger_merkle_root harus berupa 64 karakter hex SHA-256 huruf kecil.'
    );
  }

  if (
    typeof obj.bundle_digest !== 'string' ||
    !HEX_64_PATTERN.test(obj.bundle_digest)
  ) {
    errors.push('bundle_digest harus berupa 64 karakter hex SHA-256 huruf kecil.');
  }

  if (
    typeof obj.policy_epoch !== 'number' ||
    !Number.isInteger(obj.policy_epoch) ||
    obj.policy_epoch < 1
  ) {
    errors.push('policy_epoch harus bilangan bulat >= 1.');
  }

  if (
    typeof obj.max_nazhir_share_ratio !== 'number' ||
    !Number.isFinite(obj.max_nazhir_share_ratio) ||
    obj.max_nazhir_share_ratio < 0 ||
    obj.max_nazhir_share_ratio > 0.1
  ) {
    errors.push(
      'max_nazhir_share_ratio wajib berada pada rentang 0..0.10 (batas maks 10% UU No. 41/2004).'
    );
  }

  if (obj.require_full_mdr_subsidy !== true) {
    errors.push(
      'require_full_mdr_subsidy wajib bernilai true (subsidi MDR 100% menjaga keutuhan pokok wakaf).'
    );
  }

  if (
    obj.bundle_id !== undefined &&
    obj.bundle_id !== null &&
    (typeof obj.bundle_id !== 'string' || !obj.bundle_id.trim())
  ) {
    errors.push('bundle_id jika disertakan wajib berupa string tidak kosong.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    attestation: {
      contract: 'waqf-governance-anchor-v1',
      bundle_id:
        typeof obj.bundle_id === 'string' && obj.bundle_id.trim()
          ? obj.bundle_id.trim()
          : null,
      node_id:
        typeof obj.node_id === 'string' && obj.node_id.trim()
          ? obj.node_id.trim()
          : null,
      policy_epoch: obj.policy_epoch as number,
      max_nazhir_share_ratio: obj.max_nazhir_share_ratio as number,
      require_full_mdr_subsidy: true,
      sub_ledger_merkle_root: obj.sub_ledger_merkle_root as string,
      bundle_digest: obj.bundle_digest as string
    }
  };
}
