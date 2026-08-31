import type { Prisma } from "@prisma/client";

/** Jobs a user can see: their own imports/manual entries plus shared public jobs. */
export function jobVisibilityFilter(userId: string): Prisma.JobWhereInput {
  return { OR: [{ ownerId: userId }, { ownerId: null }] };
}
