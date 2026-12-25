import { expect, test as base, type Page } from "../test";
import { seedHistory, seedUser, type Seeded } from "./seed";
import { sessionCookie, startDatabase, type RealDatabase, type TestUser } from "./server";

const user = (n: number, name: string): TestUser => ({ id: `00000000-0000-4000-8000-00000000000${n}`, email: `${name}@example.invalid` });
export const USERS = { trader: user(1, "trader"), veteran: user(2, "veteran"), outsider: user(3, "outsider"), newcomer: user(4, "newcomer") };
export type Who = keyof typeof USERS;

export interface World extends RealDatabase {
  /** 40 trades, the newest 6 ungraded: the everyday journeys write here. */
  readonly trader: Seeded;
  /** 1,000 trades, all graded but the newest 4 and the oldest 3: pages must still open. */
  readonly veteran: Seeded;
}

/** One database per worker (one worker: it owns the loopback port), and `signIn` for each journey. */
export const test = base.extend<{ signIn: (who: Who) => Promise<Page> }, { world: World }>({
  world: [
    async ({}, provide) => {
      const server = await startDatabase(Object.values(USERS));
      const trader = await seedUser(server.db, USERS.trader);
      await seedHistory(server.db, trader, { trades: 40, newUngraded: 6 });
      const veteran = await seedUser(server.db, USERS.veteran);
      await seedHistory(server.db, veteran, { trades: 1000, newUngraded: 4, oldUngraded: 3 });
      await provide({ ...server, trader, veteran });
      await server.close();
    },
    { scope: "worker", timeout: 120_000 },
  ],
  signIn: async ({ world, context, page, baseURL }, provide) => {
    world.takeErrors();
    await provide(async (who) => {
      await context.clearCookies();
      await context.addCookies([sessionCookie(USERS[who], baseURL!)]);
      return page;
    });
  },
});
export { expect };
