/** @format */

function toRomanNumeral(num) {
  const map = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = num;
  let result = "";
  for (const [val, letter] of map) {
    while (n >= val) {
      result += letter;
      n -= val;
    }
  }
  return result;
}

export default function SiteFooter() {
  const year = new Date().getFullYear();
  const romanYear = toRomanNumeral(year);

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <p>
          ©{" "}
          <span title={String(year)} data-breaker-trigger="true">
            {romanYear}
          </span>{" "}
          Timothy Okoduwa
        </p>
      </div>
    </footer>
  );
}
