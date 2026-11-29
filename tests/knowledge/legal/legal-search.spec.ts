/**
 * src/knowledge/legal/legal-search.ts — 法律全文检索集成断言（夹具法律库）。
 *
 * 为什么用夹具库而不是本机库：这些断言原先只在本机存在
 * `~/.sati/knowledge/laws-full-local.db` 时才跑，CI 与新建检出永远跳过；
 * 而且候选路径里的 `宝宸知识库_Raw/Laws-1.0.0/db.sqlite3` 是**另一套 schema**
 * （没有 `law.content` 列），一旦被选中就整组 skip。两件事叠加，检索链路实际上
 * 从未被核验过。
 *
 * 夹具库按生产 schema 建（`law` + `category` 两表，`application_id="LAWS"`、
 * `user_version=1`，与 `openKnowledgeDb(LAWS_DB)` 的打开协议一致），数据是可读的
 * 真实法条文本与真实层级/分类，因此 FTS 缺失时走的 LIKE 分支、level/category
 * 过滤、`asOf` 精确时点口径都是真行为，不是 mock。
 *
 * 不建 `law_fts` 表：生产库缺 FTS 时正是 LIKE 降级路径，这条必须有覆盖。
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, describe, it } from "node:test";
import { LegalSearchEngine } from "../../../src/knowledge/legal/legal-search.js";

const CATEGORY = {
  民法商法: 1,
  行政法: 2,
  司法解释: 3,
  地方性法规: 4,
} as const;

type FixtureLaw = {
  id: string;
  level: string;
  name: string;
  publish: string | null;
  validFrom: string | null;
  expired: number;
  categoryId: number;
  content: string;
};

/** 夹具法律库：真实名称/层级/条文片段，覆盖时效三种状态（现行/已废止/施行日未知）。 */
const FIXTURE_LAWS: FixtureLaw[] = [
  {
    id: "中华人民共和国专利法_2020-10-17",
    level: "法律",
    name: "中华人民共和国专利法",
    publish: "2020-10-17",
    validFrom: "2021-06-01",
    expired: 0,
    categoryId: CATEGORY.民法商法,
    content:
      "第六十五条 侵犯专利权的赔偿数额按照权利人因被侵权所受到的实际损失确定；实际损失难以确定的，可以按照侵权人因侵权所获得的利益确定。\n第二十二条 授予专利权的发明和实用新型，应当具备新颖性、创造性和实用性。",
  },
  {
    id: "中华人民共和国专利法实施细则_2023-12-11",
    level: "行政法规",
    name: "中华人民共和国专利法实施细则",
    publish: "2023-12-11",
    validFrom: "2024-01-20",
    expired: 0,
    categoryId: CATEGORY.行政法,
    content: "第五十六条 依照专利法第三十八条的规定，申请人可以自收到驳回决定之日起三个月内请求复审。",
  },
  {
    id: "最高人民法院关于审理专利纠纷案件适用法律问题的若干规定_2015-01-29",
    level: "司法解释",
    name: "最高人民法院关于审理专利纠纷案件适用法律问题的若干规定",
    publish: "2015-01-29",
    validFrom: "2015-02-01",
    expired: 0,
    categoryId: CATEGORY.司法解释,
    content:
      "第二十条 专利法第六十五条规定的权利人因被侵权所受到的实际损失可以根据权利人因侵权所造成销量减少的总数计算。",
  },
  {
    id: "中华人民共和国商标法_2019-04-23",
    level: "法律",
    name: "中华人民共和国商标法",
    publish: "2019-04-23",
    validFrom: "2019-11-01",
    expired: 0,
    categoryId: CATEGORY.民法商法,
    content: "第六十三条 侵犯商标专用权的赔偿数额，按照权利人因被侵权所受到的实际损失确定。",
  },
  {
    id: "北京市专利保护和促进条例_2022-09-23",
    level: "地方性法规",
    name: "北京市专利保护和促进条例",
    publish: "2022-09-23",
    validFrom: "2023-01-01",
    expired: 0,
    categoryId: CATEGORY.地方性法规,
    content: "第十四条 本市建立专利导航产业发展工作机制，支持重点产业领域的专利布局。",
  },
  {
    // 已废止：asOf 精确口径必须排除（失效日期不可知，宁可漏报）。
    id: "专利代理条例_1991-03-04",
    level: "行政法规",
    name: "专利代理条例",
    publish: "1991-03-04",
    validFrom: "1991-04-01",
    expired: 1,
    categoryId: CATEGORY.行政法,
    content: "第二条 本条例所称专利代理，是指专利代理机构接受委托，以委托人的名义在代理权限范围内办理专利申请。",
  },
  {
    // 施行日未知：asOf 检索不返回，但须计入 unknownDateCount（不得静默丢弃）。
    id: "关于专利电子申请有关事项的通知_2010-09-01",
    level: "部门规章",
    name: "关于专利电子申请有关事项的通知",
    publish: "2010-09-01",
    validFrom: null,
    expired: 0,
    categoryId: CATEGORY.行政法,
    content: "为进一步提高专利审查效率，自本通知施行之日起，专利申请人可以通过电子方式提出专利申请。",
  },
];

function createLawFixture(dbPath: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE category (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        folder TEXT NOT NULL,
        isSubFolder INTEGER NOT NULL DEFAULT 0,
        "group" TEXT,
        "order" INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE law (
        id TEXT PRIMARY KEY,
        level TEXT NOT NULL,
        name TEXT NOT NULL,
        filename TEXT,
        publish TEXT,
        expired INTEGER NOT NULL DEFAULT 0,
        category_id INTEGER NOT NULL,
        subtitle TEXT,
        valid_from TEXT,
        content TEXT,
        "order" INTEGER NOT NULL DEFAULT 0
      );
      PRAGMA user_version = 1;
      PRAGMA application_id = 0x4c415753;
    `);
    const insertCategory = db.prepare(
      'INSERT INTO category (id, name, folder, isSubFolder, "group", "order") VALUES (?, ?, ?, ?, ?, ?)',
    );
    let order = 0;
    for (const [name, id] of Object.entries(CATEGORY)) {
      insertCategory.run(id, name, name, 0, name, order++);
    }
    const insertLaw = db.prepare(
      'INSERT INTO law (id, level, name, filename, publish, expired, category_id, subtitle, valid_from, content, "order") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const law of FIXTURE_LAWS) {
      insertLaw.run(
        law.id,
        law.level,
        law.name,
        null,
        law.publish,
        law.expired,
        law.categoryId,
        null,
        law.validFrom,
        law.content,
        0,
      );
    }
  } finally {
    db.close();
  }
}

describe("legal-search（夹具法律库，无 law_fts → LIKE 降级路径）", () => {
  let dir: string;
  let engine: LegalSearchEngine;

  before(() => {
    dir = mkdtempSync(join(tmpdir(), "sati-legal-search-"));
    const dbPath = join(dir, "laws-full-local.db");
    createLawFixture(dbPath);
    engine = new LegalSearchEngine(dbPath);
  });

  after(() => {
    engine.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("count 返回库内法规总数", () => {
    assert.equal(engine.count(), FIXTURE_LAWS.length);
  });

  it("无 law_fts 表时 FTS 不可用，检索走 LIKE 且能命中", () => {
    assert.equal(engine.ftsAvailable, false, "夹具库无 law_fts，应走 LIKE 降级");
    const results = engine.search("专利法", { limit: 5 });
    assert.ok(results.length > 0, "应命中含「专利法」的法规");
    const names = results.map(r => r.name).join("|");
    assert.ok(names.includes("专利法") || names.includes("专利"), `未命中专利相关法规: ${names}`);
  });

  it("按层级过滤司法解释：结果层级全部匹配", () => {
    const results = engine.search("专利", { limit: 5, level: "司法解释" });
    assert.ok(results.length > 0, "夹具库含司法解释");
    for (const r of results) {
      assert.equal(r.level, "司法解释");
    }
  });

  it("按分类过滤：category 名称命中 AND 关系", () => {
    const results = engine.search("专利", { limit: 10, category: "地方性法规" });
    assert.ok(results.length > 0);
    for (const r of results) {
      assert.equal(r.categoryName, "地方性法规");
    }
  });

  it("findByName 精确查法规名称", () => {
    const results = engine.findByName("专利法", 3);
    assert.ok(results.length > 0);
    assert.ok(results.some(r => r.name.includes("专利法")));
  });

  it("getById 查询与名称检索一致", () => {
    const byName = engine.findByName("专利法", 1);
    assert.ok(byName.length > 0);
    const byId = engine.getById(byName[0]!.id);
    assert.ok(byId);
    assert.equal(byId.name, byName[0]!.name);
  });

  it("getByIds 批量查询与逐条 getById 一致", () => {
    const byName = engine.findByName("专利法", 3);
    assert.ok(byName.length >= 2, "夹具库应有多条含「专利法」的记录");
    const ids = byName.slice(0, 2).map(r => r.id);
    const batch = engine.getByIds(ids);
    assert.equal(batch.length, 2, "批量应取回全部 id");
    const byId = ids.map(id => engine.getById(id)).filter((r): r is NonNullable<typeof r> => r !== undefined);
    assert.deepEqual(batch.map(r => r.id).sort(), byId.map(r => r.id).sort(), "getByIds 结果应与逐条 getById 一致");
  });

  it("getByIds 去重与空输入", () => {
    const first = FIXTURE_LAWS[0]!;
    assert.equal(engine.getByIds([]).length, 0);
    assert.equal(engine.getByIds([first.id, first.id]).length, 1, "重复 id 应去重");
  });

  it("getCategories 返回分类", () => {
    const categories = engine.getCategories();
    assert.equal(categories.length, Object.keys(CATEGORY).length);
    assert.ok(categories.some(c => c.name === "民法商法"));
  });

  it("短查询（2 字符）走 LIKE 不崩溃", () => {
    const results = engine.search("专利", { limit: 3 });
    assert.ok(Array.isArray(results));
  });

  it("asOf 精确时点：排除未施行与已废止，并回报施行日未知条数", () => {
    const at = engine.searchAt("专利", { limit: 10, asOf: "2021-01-01" });
    // 2021-01-01 时点：专利法（2021-06-01 施行）尚未生效，实施细则/司法解释/地方条例亦未生效；
    // 已废止的《专利代理条例》按 expired=1 排除；施行日未知的通知进入 unknownDateCount。
    assert.ok(
      at.results.every(r => r.validFrom !== undefined && r.validFrom <= "2021-01-01" && r.expired === 0),
      "时点结果必须满足 valid_from <= asOf 且未失效",
    );
    assert.ok(at.meta.unknownDateCount > 0, "施行日未知的候选必须被计数（不得静默丢弃）");
    assert.equal(at.meta.timeFilter, "exact");
  });
});
