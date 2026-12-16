const path = require('node:path');

const webpack = require('webpack');

const { version } = require('../perfcompare-cli/package.json');

module.exports = {
  mode: 'production',
  target: 'node22',
  entry: path.resolve(__dirname, '../src/cli/index.ts'),
  output: {
    path: path.resolve(__dirname, '../build-cli'),
    filename: 'perfcompare-cli.cjs',
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js'],
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        exclude: /node_modules/,
        loader: 'ts-loader',
        options: { transpileOnly: true, compilerOptions: { noEmit: false } },
      },
    ],
  },
  optimization: { minimize: false },
  plugins: [
    new webpack.DefinePlugin({ CLI_VERSION: JSON.stringify(version) }),
    new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
    new webpack.BannerPlugin({
      banner: '#!/usr/bin/env node',
      raw: true,
      entryOnly: true,
    }),
  ],
};
