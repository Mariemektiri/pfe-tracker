const format = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

// 0,1 Mo et plus en Mo, sinon en ko.
export const formatFileSize = (bytes: number) =>
  bytes < 100_000
    ? `${Math.ceil(bytes / 1000)} ko`
    : `${format.format(bytes / 1_000_000)} Mo`;
