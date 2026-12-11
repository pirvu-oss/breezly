const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
// Share the pure money module with the Edge Functions.
config.watchFolders = [path.resolve(__dirname, '../supabase/functions/_shared')];
module.exports = config;
