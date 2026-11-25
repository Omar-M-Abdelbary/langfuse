import { takeAddresses } from "@/src/components/EmailTagInput/fns/takeAddresses";

describe("takeAddresses while typing", () => {
  const typing = (text: string) => takeAddresses(text, { isTyping: true });

  it.each([
    "foo, test@",
    ", test@",
    "  test@",
    "test@ company.com",
    "test @company.com",
    "David Kim",
  ])("keeps %j as typed", (text) => {
    expect(typing(text)).toEqual({ addresses: [], rest: text });
  });

  it("ends a valid address with a space or a comma", () => {
    expect(typing("ada@company.com ")).toEqual({
      addresses: ["ada@company.com"],
      rest: "",
    });
    expect(typing("foo, test@company.com,")).toEqual({
      addresses: ["test@company.com"],
      rest: "foo ",
    });
  });

  it("joins an address split by stray spaces once a comma ends it", () => {
    expect(typing("test@ company.com,")).toEqual({
      addresses: ["test@company.com"],
      rest: "",
    });
  });

  it("keeps the word still being typed after a pasted list", () => {
    expect(typing("ada@company.com bob@company.com, carl@comp")).toEqual({
      addresses: ["ada@company.com", "bob@company.com"],
      rest: "carl@comp",
    });
  });
});

describe("takeAddresses on a paste from another app", () => {
  const typing = (text: string) => takeAddresses(text, { isTyping: true });

  it("takes the address out of an email client's To: line", () => {
    expect(
      typing('Ana Lima <ana@acme.example>; "Ross, Bob" <bob@acme.example>,'),
    ).toEqual({
      addresses: ["ana@acme.example", "bob@acme.example"],
      rest: "",
    });
  });

  it("keeps an address pasted before a `Name <address>` in the same chunk", () => {
    expect(typing("alice@example.com Bob <bob@example.com> ")).toEqual({
      addresses: ["alice@example.com", "bob@example.com"],
      rest: "",
    });
  });

  it("ends each line of a pasted column, a typo included", () => {
    expect(typing("ana@acme.example\nbob@acme\r\ncarl@acme.example\n")).toEqual(
      {
        addresses: ["ana@acme.example", "bob@acme", "carl@acme.example"],
        rest: "",
      },
    );
  });

  it("ends each cell of a pasted row", () => {
    expect(typing("ana@acme.example\tbob@acme\t")).toEqual({
      addresses: ["ana@acme.example", "bob@acme"],
      rest: "",
    });
  });
});

describe("takeAddresses on Enter or blur", () => {
  const ending = (text: string) => takeAddresses(text, { isTyping: false });

  it("drops stray spaces inside a single address", () => {
    expect(ending(" test @ company.com ")).toEqual({
      addresses: ["test@company.com"],
      rest: "",
    });
  });

  it("repairs only the address next to a search word, not the search word", () => {
    expect(ending("John john@ company.com")).toEqual({
      addresses: ["john@company.com"],
      rest: "John",
    });
  });

  it("keeps words without an @ next to a valid address", () => {
    expect(ending("foo test@company.com")).toEqual({
      addresses: ["test@company.com"],
      rest: "foo",
    });
  });

  it("keeps an address before a `Name <address>` when the chunk ends", () => {
    expect(ending("alice@example.com Bob <bob@example.com>")).toEqual({
      addresses: ["alice@example.com", "bob@example.com"],
      rest: "",
    });
  });

  it("turns a malformed address into a chip, so it shows as invalid", () => {
    expect(ending("ada@")).toEqual({ addresses: ["ada@"], rest: "" });
  });

  it("leaves a search untouched", () => {
    expect(ending("ada love")).toEqual({ addresses: [], rest: "ada love" });
  });
});
