import { describe, expect, it } from "vitest";
import { MODULOS, acessosEfetivos, modulosDoPlano, podeAceder } from "../../src/lib/acessos.js";

const start = { temContasFinanceiras: false, temRelatoriosAvancados: false, temEquipa: false };
const pro = { temContasFinanceiras: true, temRelatoriosAvancados: true, temEquipa: false };
const business = { temContasFinanceiras: true, temRelatoriosAvancados: true, temEquipa: true };

describe("modulosDoPlano", () => {
  it("sem empresa não há módulos", () => {
    expect(modulosDoPlano(null)).toEqual([]);
  });

  it("trial tem acesso total, seja qual for o plano", () => {
    expect(modulosDoPlano({ estado: "trial", plano: start })).toEqual([...MODULOS]);
  });

  it("Start não inclui contas, relatórios nem equipa", () => {
    const m = modulosDoPlano({ estado: "ativa", plano: start });
    for (const x of ["contas-pagar", "contas-receber", "relatorios", "equipa"]) expect(m).not.toContain(x);
    expect(m).toContain("pedidos");
  });

  it("Pro inclui contas e relatórios mas não equipa", () => {
    const m = modulosDoPlano({ estado: "ativa", plano: pro });
    expect(m).toContain("contas-pagar");
    expect(m).toContain("relatorios");
    expect(m).not.toContain("equipa");
  });

  it("Business inclui tudo", () => {
    expect(modulosDoPlano({ estado: "ativa", plano: business })).toEqual([...MODULOS]);
  });
});

describe("acessosEfetivos", () => {
  const empresa = { estado: "ativa", plano: pro };

  it("administrador da empresa recebe todos os módulos do plano", () => {
    const a = acessosEfetivos({ isAdmin: false, perfil: "administrador", acessos: [] }, empresa);
    expect(a).toEqual(modulosDoPlano(empresa));
  });

  it("outros perfis recebem só o que lhes foi atribuído", () => {
    const a = acessosEfetivos({ isAdmin: false, perfil: "funcionario", acessos: ["pedidos", "clientes"] }, empresa);
    expect(a.sort()).toEqual(["clientes", "pedidos"]);
  });

  it("o plano limita as telas atribuídas", () => {
    const a = acessosEfetivos(
      { isAdmin: false, perfil: "gerente", acessos: ["pedidos", "equipa", "relatorios"] },
      empresa,
    );
    expect(a).not.toContain("equipa");
    expect(a).toContain("relatorios");
  });

  it("admin do sistema não tem módulos de empresa", () => {
    expect(acessosEfetivos({ isAdmin: true, perfil: null, acessos: [] }, null)).toEqual([]);
  });
});

describe("podeAceder", () => {
  it("leitura é mais ampla do que escrita", () => {
    // Quem só tem "pedidos" pode ler clientes (para criar pedidos) e escrever clientes.
    expect(podeAceder(["pedidos"], "clientes", false)).toBe(true);
    // ...mas não pode escrever produtos nem ler contas a pagar.
    expect(podeAceder(["pedidos"], "produtos", true)).toBe(false);
    expect(podeAceder(["pedidos"], "contas-pagar", false)).toBe(false);
  });

  it("sem acessos não há acesso a nada", () => {
    expect(podeAceder([], "pedidos", false)).toBe(false);
  });

  it("equipa exige o módulo equipa", () => {
    expect(podeAceder(["pedidos"], "equipa", false)).toBe(false);
    expect(podeAceder(["equipa"], "equipa", true)).toBe(true);
  });
});
