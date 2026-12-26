module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({error: 'Method not allowed'});
  }
  const id = req.query.imdb;
  if (typeof id !== 'string' || !/^tt\d{5,12}$/.test(id)) {
    return res.status(400).json({error: 'Invalid IMDb title ID'});
  }
  const apiKey = process.env.OMDB_API_KEY;
  if (!apiKey) return res.status(200).json({});

  try {
    const url = new URL('https://www.omdbapi.com/');
    url.search = new URLSearchParams({i: id, apikey: apiKey});
    const response = await fetch(url, {signal: AbortSignal.timeout(5000)});
    if (!response.ok) return res.status(502).json({error: 'Ratings source unavailable'});
    const data = await response.json();
    if (data.imdbID !== id) return res.status(200).json({});
    const tomatoes = Array.isArray(data.Ratings)
      ? data.Ratings.find(rating => rating.Source === 'Rotten Tomatoes')?.Value
      : null;
    const imdb = Number(data.imdbRating);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({
      imdb: imdb > 0 && imdb <= 10 ? imdb : null,
      tomatoes: /^(?:100|\d{1,2})%$/.test(tomatoes || '') ? tomatoes : null
    });
  } catch {
    return res.status(502).json({error: 'Ratings source unavailable'});
  }
};
