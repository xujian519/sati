/**
 * 专利公开数据源抽象（P1-5）。
 *
 * 现状：Sati 的检索走 nuo（多源聚合）。官方数据源（EPO OPS / USPTO ODP / CNIPA）
 * 的价值是**法律状态与同族**的权威性，但直接接入会把供应商格式、配额、去重逻辑
 * 散落到检索链路。本模块提供 source-neutral 的 `Publication` 记录 + provider seam
 * + 滚动窗口配额 + 同族去重，具体 provider 实现按需注入（默认不接任何官方源）。
 */

/** 数据源标识。 */
export const PUBLICATION_SOURCES = ["nuo", "epo_ops", "uspto_odp", "cnipa", "manual"] as const;
export type PublicationSource = (typeof PUBLICATION_SOURCES)[number];

/** 数据源优先级（同族去重时保留更高优先级的一条；数值越小越优先）。 */
const SOURCE_PRIORITY: Record<PublicationSource, number> = {
  cnipa: 0,
  epo_ops: 1,
  uspto_odp: 1,
  nuo: 2,
  manual: 3,
};

export type Publication = {
  source: PublicationSource;
  /** 原始公开号（保留供应商写法，供回溯）。 */
  rawNumber: string;
  /** 规范化公开号（见 normalizePublicationNumber）。 */
  number: string;
  /** 国别/组织代码（CN/US/EP/JP……）。 */
  country: string;
  /** 文献种类代码（A/B/U……，可空）。 */
  kind?: string;
  /** 品牌化同族 id（见 deriveFamilyId）。 */
  familyId: string;
  title?: string;
  abstract?: string;
  /** 公开日 YYYY-MM-DD。 */
  publicationDate?: string;
  ipc?: string[];
};

/**
 * 规范化公开号：去空白与分隔符、大写、拆出国别与种类码。
 * 例：`CN 2023 1234567.8 A` → number `CN202312345678`、kind `A`；
 *     `US 11,234,567 B2` → number `US11234567`、kind `B2`。
 * 注意：中国申请号里的校验位「.X」不是种类码，这里只做字符清洗，不做法律校验。
 */
export function normalizePublicationNumber(raw: string): { number: string; country: string; kind?: string } {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const country = /^[A-Z]{2}/.exec(cleaned)?.[0] ?? "";
  const rest = country === "" ? cleaned : cleaned.slice(2);
  // 末位「字母[数字]」且前面有数字 ⇒ 视为种类码（A/B2/U/C……）。
  const kindMatch = /^(.+?)([A-Z]\d?)$/.exec(rest);
  const kind = kindMatch !== null && /\d/.test(kindMatch[1]!) ? kindMatch[2] : undefined;
  const number = `${country}${kind === undefined ? rest : kindMatch![1]}`;
  return { number, country, ...(kind !== undefined ? { kind } : {}) };
}

/**
 * 品牌化同族 id：`family:<country>:<去掉种类码的号>`。
 *
 * 只按「国别 + 号」聚合是**保守**的同族近似：真正的同族需要优先权/家族表，
 * 那属于官方 provider 的能力；在没有家族数据时，宁可少合并（把不同文献留作两条）
 * 也不要错合并（把两条不同发明吞成一条）。
 */
export function deriveFamilyId(number: string, country: string): string {
  return `family:${country}:${number}`;
}

/**
 * 构造 Publication（唯一入口，保证 number/familyId 一致）。
 */
export function createPublication(input: {
  source: PublicationSource;
  rawNumber: string;
  title?: string;
  abstract?: string;
  publicationDate?: string;
  ipc?: string[];
}): Publication {
  const normalized = normalizePublicationNumber(input.rawNumber);
  return {
    source: input.source,
    rawNumber: input.rawNumber,
    number: normalized.number,
    country: normalized.country,
    ...(normalized.kind !== undefined ? { kind: normalized.kind } : {}),
    familyId: deriveFamilyId(normalized.number, normalized.country),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.abstract !== undefined ? { abstract: input.abstract } : {}),
    ...(input.publicationDate !== undefined ? { publicationDate: input.publicationDate } : {}),
    ...(input.ipc !== undefined ? { ipc: [...input.ipc] } : {}),
  };
}

/** 同族去重：每族保留来源优先级最高的一条（同优先级保留先出现者）。 */
export function dedupeByFamily(publications: readonly Publication[]): Publication[] {
  const best = new Map<string, Publication>();
  for (const publication of publications) {
    const current = best.get(publication.familyId);
    if (current === undefined || SOURCE_PRIORITY[publication.source] < SOURCE_PRIORITY[current.source]) {
      best.set(publication.familyId, publication);
    }
  }
  return [...best.values()];
}

/** 官方式 provider 的统一接口（实现方负责鉴权/格式转换/限流）。 */
export type PublicationProvider = {
  readonly id: PublicationSource;
  search(query: string, options?: { limit?: number; signal?: AbortSignal }): Promise<Publication[]>;
};

export type QuotaConfig = {
  /** 窗口内允许的调用次数。 */
  limit: number;
  /** 窗口长度（毫秒）。 */
  windowMs: number;
};

export type QuotaState = {
  used: number;
  /** 当前窗口起点（毫秒时间戳）。 */
  windowStart: number;
  /** 下一次可用时间（超额时）。 */
  retryAfterMs?: number;
};

export class QuotaExceededError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number,
  ) {
    super(message);
    this.name = "QuotaExceededError";
  }
}

/**
 * 滚动窗口配额（进程内；多实例部署需外部限流，这里只防单进程打爆供应商）。
 * 时间通过 `now` 注入，便于测试与确定性重放。
 */
export class RollingWindowQuota {
  private used = 0;
  private windowStart: number;

  constructor(
    private readonly config: QuotaConfig,
    private readonly now: () => number = Date.now,
  ) {
    if (!Number.isInteger(config.limit) || config.limit < 1) throw new RangeError("quota.limit 必须为正整数");
    if (!Number.isFinite(config.windowMs) || config.windowMs <= 0) throw new RangeError("quota.windowMs 必须为正");
    this.windowStart = now();
  }

  private roll(): void {
    const ts = this.now();
    if (ts - this.windowStart >= this.config.windowMs) {
      this.windowStart = ts;
      this.used = 0;
    }
  }

  /** 尝试占用一次配额；超额返回 false（不抛错，便于调用方降级）。 */
  tryAcquire(): boolean {
    this.roll();
    if (this.used >= this.config.limit) return false;
    this.used += 1;
    return true;
  }

  /** 占用一次配额；超额抛 QuotaExceededError（fail-closed 调用方可选）。 */
  acquire(): void {
    if (!this.tryAcquire()) {
      const ts = this.now();
      throw new QuotaExceededError(
        `配额已用尽（${this.config.limit}/${this.config.windowMs}ms）`,
        Math.max(0, this.config.windowMs - (ts - this.windowStart)),
      );
    }
  }

  snapshot(): QuotaState {
    this.roll();
    return { used: this.used, windowStart: this.windowStart };
  }
}

export type PublicationProviderConfig = {
  id: PublicationSource;
  /** 默认关闭：官方源需凭据与配额，显式开启才生效。 */
  enabled: boolean;
  quota?: QuotaConfig;
};

/** pilot 配置里的默认值：全部官方源关闭（零网络、零凭据）。 */
export function defaultPublicationProviderConfigs(): PublicationProviderConfig[] {
  return [
    { id: "cnipa", enabled: false, quota: { limit: 60, windowMs: 60_000 } },
    { id: "epo_ops", enabled: false, quota: { limit: 30, windowMs: 60_000 } },
    { id: "uspto_odp", enabled: false, quota: { limit: 30, windowMs: 60_000 } },
  ];
}
