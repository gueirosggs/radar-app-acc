# radar-app-acc — Radar APP/ACC (CRCEA-SE)

Simulador/visualizador radar APP/ACC (2D STARS + 3D) com módulo de treino e avaliação ATCO. Vite + TypeScript.
Especificação: `docs/prompt_principal.md` (principal) e `docs/modulo_avaliacao_atco.md` (anexo).
Idealização, concepção operacional, requisitos e validação crítica: Gilmar Gueiros da Silva.

> O sistema produz **evidência**. Não decide habilitação; a decisão segue a ICA 100-18 e a cadeia de comando.

## Estrutura
| Pasta | Conteúdo |
|---|---|
| `core/` | motor de simulação, sem dependência de interface (`geo.ts`, `exercicios/a5_rosa.ts`) |
| `data/` | `normas.json` (fontes, rótulo "conferir edição vigente") e configurações |
| `view2d/`, `view3d/`, `ui/` | aguardam o prompt principal |
| `tests/` | testes Vitest; `tests/ref/` guarda a referência oficial e as medições |
| `docs/` | documentação por exercício |

## Instalação e uso
Requisitos: Node 22+, Python 3 (só para a referência).
```
npm install
npm test        # testes de aceite
npm run dev     # servidor Vite
npm run build   # checagem de tipos + build
```

## Estado (07/12/2026)
- F1 parcial: motor do A5 + teste de aceite (16/16 dentro de ±0,3 NM; gate 16/16 exato). Ver `docs/A5_rosa_dos_ventos.md`.
- Catálogo de 24 tipos de exercício (formar, perfil, reciclar): `docs/catalogo_exercicios.md`.
- Pendente: prompt principal (interface 2D/3D), núcleo de dados (Aluno, Tentativa, Evento), A1–A4.
