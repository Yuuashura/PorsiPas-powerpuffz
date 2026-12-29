import type { Request, Response } from "express";
import type { Pool, QueryResultRow } from "pg";
import { PAGE_SIZE, parsePage, type Page } from "../shared/paging";
import { refuse } from "./http";

type ListQuery = { text: string; values: unknown[] };

/** Rows can disappear while someone reads, so a page past the end shows the last one. The query needs an ORDER BY that never ties. */
async function readPage<Row extends QueryResultRow>(pool: Pool, { text, values }: ListQuery, requested: number): Promise<Page<Row>> {
  const { rows: [{ total }] } = await pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM (${text}) AS listed`, values);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requested, pages);
  const { rows } = await pool.query<Row>(`${text} LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`, values);
  return { rows, page, pages };
}

/** Answers with the page named in `?page=`, so a list that grows every day stays quick to open. */
export async function sendPage<Row extends QueryResultRow>(request: Request, response: Response, pool: Pool, query: ListQuery) {
  const page = parsePage(request.query.page);
  if (!page) return refuse(response, "Nomor halaman tidak valid.");
  return response.json(await readPage<Row>(pool, query, page));
}
