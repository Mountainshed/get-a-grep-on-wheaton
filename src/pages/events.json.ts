import type { APIRoute } from 'astro';
import { getEvents, getGeneratedAt, toClientEvent } from '../lib/data';

/** Everything the search page needs, fetched after the first page renders. */
export const GET: APIRoute = () =>
  new Response(JSON.stringify({ generated_at: getGeneratedAt(), events: getEvents().map(toClientEvent) }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
