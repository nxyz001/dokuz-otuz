import type { NextConfig } from "next";

const config: NextConfig = {
  // Köşedeki geliştirici düğmesi gizli; hatalar yine görünür.
  devIndicators: false,
  // libsql yerel ikili dosya kullanır; paketlenmeden sunucuda bırakılır.
  serverExternalPackages: ["@libsql/client", "libsql"],
};
export default config;
