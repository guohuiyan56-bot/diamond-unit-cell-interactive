// Count page loads without blocking the interactive model.
fetch("https://countapi.mileshilliard.com/api/v1/hit/diamond_en_analytics_20261222_a810", { cache: "no-store", keepalive: true }).catch(() => {});
