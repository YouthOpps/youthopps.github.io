// The static build prepends the exact collection bounds and shared 404 page.
const origin = 'https://youthopps.org';

function notFound(request) {
  return new Response(request.method === 'HEAD' ? null : site.notFound, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const www = url.hostname === 'www.youthopps.org';
    if (!www && url.hostname !== 'youthopps.org') {
      return env.ASSETS.fetch(request);
    }

    const path = url.pathname;
    const pretty = path.replace(/\/index\.html$/, '/');
    const directory = pretty.endsWith('/') ? pretty : pretty + '/';
    const page = directory.match(/\/page\/([1-9]\d*)\/$/);
    const base = page ? directory.slice(0, page.index + 1) : directory;
    const limit = site.limits[base];
    const pages = url.searchParams.getAll('page');
    let target = site.aliases[pretty] ||
        (path.startsWith('/contributors/') ? '/' : path);
    if (limit && pages.length) {
      // Only a single positive decimal page on a built collection is valid.
      const number = Number(pages[0]);
      if (pages.length !== 1 || !/^[1-9]\d*$/.test(pages[0]) ||
          !Number.isSafeInteger(number) || number > limit) {
        return notFound(request);
      }
      target = number === 1 ? base : base + 'page/' + number + '/';
      url.searchParams.delete('page');
    } else if (limit && directory === base + 'page/1/') {
      target = base;
    } else if ((www || url.protocol === 'http:') && target === path && !path.endsWith('/') &&
        (limit || site.directories.includes(directory) ||
        /^\/opportunity\/[\w-]+\/$/.test(directory))) {
      target = directory;
    }
    if (www || url.origin !== origin || target !== path || (limit && pages.length)) {
      // Never resolve a user-supplied path (including //host) as an origin.
      return Response.redirect(origin + target + url.search, 301);
    }
    // A previous deployment's country listing can still be cached as an asset.
    // The current build's collection bounds decide whether that page exists.
    const country = /^\/(?:countries|opportunities(?:\/[a-z-]+)?(?:\/from)?)\/(?:[a-z]{2}|unknown)\/$/;
    if (country.test(base) && !site.directories.includes(directory)) {
      if (!limit || (page && Number(page[1]) > limit)) return notFound(request);
    }
    return env.ASSETS.fetch(request);
  },
};
