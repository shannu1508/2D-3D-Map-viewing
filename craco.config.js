const CopyWebpackPlugin = require("copy-webpack-plugin");
const path = require("path");

module.exports = {
  webpack: {
    configure: (webpackConfig) => {
      webpackConfig.plugins.push(
        new CopyWebpackPlugin({
          patterns: [
            {
              from: path.resolve(__dirname, "node_modules/cesium/Build/Cesium"),
              to: "cesium",
            },
          ],
        })
      );
      return webpackConfig;
    },
  },
};