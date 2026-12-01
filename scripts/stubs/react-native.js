// Stub för react-native när skripten (scripts/) läser data/*.ts i Node.
// data/productImages.ts gör om require(bild) till en adress med
// Image.resolveAssetSource; här blir adressen bildfilens sökväg, som seed
// laddar upp till Supabase Storage.
module.exports = {
  Image: {
    resolveAssetSource: (source) => ({ uri: source }),
  },
};
