import type { APIRoute } from 'astro';
import { wrappedBooks } from '~/lib/wrapped';

/** What is inside each parcel on the home page. Fetched when a reader gets near one. */
export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await wrappedBooks()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
