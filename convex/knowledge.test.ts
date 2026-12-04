/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
const modules = import.meta.glob("./**/*.*s");
const setup = () => { const t = convexTest(schema, modules); return { t, a: t.withIdentity({ subject: "user-a" }), b: t.withIdentity({ subject: "user-b" }), guest: t.withIdentity({ subject: "g", is_anonymous: true } as any), boss: t.withIdentity({ subject: "boss" }) }; };
const makeAdmin = (t: any, id: string) => t.run((ctx: any) => ctx.db.insert("admins", { userId: id, until: Date.now() + 3600e3 }));

test("signed out and guests are turned away", async () => {
  const { t, guest } = setup();
  await expect(t.query(api.kb.list, {})).rejects.toThrow(/Sign in/);
  await expect(guest.mutation(api.kb.add, { kind: "fact", text: "I like orbs" })).rejects.toThrow(/Guests/);
});

test("your items are yours: add, search, privacy, dedupe, Spaces", async () => {
  const { a, b } = setup();
  await a.mutation(api.kb.add, { kind: "about", title: "School", text: "I'm in 11th grade at North Stanly" });
  const id = await a.mutation(api.kb.add, { kind: "note", title: "Bio notes", text: "Mitochondria is the powerhouse of the cell. Photosynthesis happens in chloroplasts." });
  const again = await a.mutation(api.kb.add, { kind: "fact", text: "My favorite color is green" });
  expect(await a.mutation(api.kb.add, { kind: "fact", text: "my favorite color is green" })).toEqual(again);
  await a.mutation(api.kb.add, { kind: "note", title: "Physics", text: "Chloroplasts in the lab project", space: "Science fair" });
  const r = await a.query(api.kb.search, { q: "chloroplasts" });
  expect(r.about[0].text).toMatch(/11th grade/);
  expect(r.hits.map((h: any) => h.title)).toEqual(["Bio notes"]);                        // the Space-only note stays out
  expect((await a.query(api.kb.search, { q: "chloroplasts", space: "Science fair" })).hits.length).toBe(2);
  expect((await b.query(api.kb.search, { q: "chloroplasts" })).hits).toEqual([]);         // someone else sees nothing
  await expect(b.query(api.kb.get, { id })).rejects.toThrow(/isn't in your/);
  await expect(b.mutation(api.kb.remove, { id })).rejects.toThrow();
  await a.mutation(api.kb.update, { id, useInChats: false });
  expect((await a.query(api.kb.search, { q: "chloroplasts" })).hits).toEqual([]);         // switched off for chats
  expect((await a.query(api.kb.status, {})).items).toBe(4);
});

test("links need an address; limits hold", async () => {
  const { t, a } = setup();
  await expect(a.mutation(api.kb.add, { kind: "link", text: "x page", url: "ftp://nope" })).rejects.toThrow(/web address/);
  await t.run(async (ctx: any) => { for (let i = 0; i < 300; i++) await ctx.db.insert("items", { userId: "user-a", kind: "note", title: "n" + i, text: "note " + i, tags: [], source: "t", useInChats: true, shareForTraining: false, createdAt: i, updatedAt: i }); });
  await expect(a.mutation(api.kb.add, { kind: "note", text: "one more" })).rejects.toThrow(/full/);
});

test("Memory moves over once", async () => {
  const { a } = setup();
  const items = [{ text: "call me Luke" }, { text: "I'm in 11th grade" }, { text: "call me Luke" }, { text: "uses a Mac", space: "Work" }];
  expect((await a.mutation(api.kb.importMemory, { items, source: "memory" })).added).toBe(3);
  expect((await a.mutation(api.kb.importMemory, { items, source: "memory" })).added).toBe(0);
});

test("files: upload, size limit, delete removes the file", async () => {
  const { t, a } = setup();
  await a.mutation(api.kb.uploadUrl, {});
  const sid = await t.run((ctx: any) => ctx.storage.store(new Blob(["Syllabus: unit 1 is cells"], { type: "text/plain" })));
  const id = await a.mutation(api.kb.addFile, { storageId: sid, fileName: "syllabus.txt", text: "Syllabus: unit 1 is cells" });
  expect((await a.query(api.kb.get, { id })).fileUrl).toBeTruthy();
  const big = await t.run((ctx: any) => ctx.storage.store(new Blob([new Uint8Array(6 * 1024 * 1024)])));
  await expect(a.mutation(api.kb.addFile, { storageId: big, fileName: "big.pdf", text: "x" })).rejects.toThrow(/5 MB/);
  await a.mutation(api.kb.remove, { id });
  expect(await t.run((ctx: any) => ctx.storage.get(sid))).toBeNull();
});

test("Teach Nexus → Admin review → lessons every agent uses; sharing is opt-in and scrubbed", async () => {
  const { t, a, b, boss } = setup();
  await a.mutation(api.teach.submit, { kind: "correction", text: "Flash said the Cirkts shop is in Settings", wrong: "Settings", right: "The Cirkts shop is in the ☰ menu. Email me at kid@example.com", agent: "flash" });
  await expect(a.query(api.admin.queue, { status: "pending", paginationOpts: { numItems: 10, cursor: null } })).rejects.toThrow(/Apoji Team/);
  await makeAdmin(t, "boss");
  const q = await boss.query(api.admin.queue, { status: "pending", paginationOpts: { numItems: 10, cursor: null } });
  expect(q.page.length).toBe(1);
  expect(q.page[0].right).toMatch(/\[email\]/);                                            // scrubbed
  const lessonId = await boss.mutation(api.admin.review, { id: q.page[0]._id, action: "approve" });
  const found = await b.query(api.lessons.search, { q: "Cirkts shop", agent: "flash" });
  expect(found[0].id).toEqual(lessonId);
  expect(await t.query(api.lessons.search, { q: "Cirkts shop", agent: "lyte" })).toEqual([]); // scoped to Flash
  await t.mutation(api.lessons.used, { ids: [lessonId] });
  expect((await boss.query(api.admin.stats, {})).lessonUses).toBe(1);
  expect((await a.query(api.teach.mine, {}))[0].status).toBe("approved");
  // a personal item only reaches the queue when shared, and leaves when unshared
  const id = await a.mutation(api.kb.add, { kind: "note", title: "Tip", text: "Hold Alt+Shift+C for the Command Center. My phone is 704-555-1234" });
  await a.mutation(api.kb.setShare, { id, share: true });
  let p = await boss.query(api.admin.queue, { status: "pending", paginationOpts: { numItems: 10, cursor: null } });
  expect(p.page[0].text).toMatch(/\[phone\]/);
  await a.mutation(api.kb.setShare, { id, share: false });
  p = await boss.query(api.admin.queue, { status: "pending", paginationOpts: { numItems: 10, cursor: null } });
  expect(p.page.length).toBe(0);
});

test("docs import replaces the last one; delete everything", async () => {
  const { t, a, boss } = setup();
  await makeAdmin(t, "boss");
  await boss.mutation(api.admin.importDocs, { docs: [{ title: "Command Center", text: "Open the Command Center with Alt+Shift+C" }, { title: "Orb skins", text: "Orb skins are in the Cirkts shop" }] });
  await boss.mutation(api.admin.importDocs, { docs: [{ title: "Command Center", text: "Open the Command Center with Alt+Shift+C" }] });
  expect((await boss.query(api.admin.stats, {})).lessons).toBe(1);
  await a.mutation(api.kb.add, { kind: "fact", text: "I like orbs" });
  await expect(a.mutation(api.kb.wipe, { confirm: "nope" } as any)).rejects.toThrow();
  expect((await a.mutation(api.kb.wipe, { confirm: "DELETE EVERYTHING" })).deleted).toBe(1);
  expect((await boss.query(api.admin.stats, {})).items).toBe(0);                          // stats are counts only
});
