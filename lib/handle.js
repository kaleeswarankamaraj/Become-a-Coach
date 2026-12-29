// Runs a page's code and turns any failure into a plain message.
export const handle = run => ({
  async fetch(request) {
    try {
      return await run(request);
    } catch (error) {
      // Log what failed, never who it was about.
      console.error('Request failed', new URL(request.url).pathname, error?.code || '', error?.message);
      return new Response('Something went wrong. Please try again.', { status: 500, headers: { 'cache-control': 'no-store' } });
    }
  },
});
