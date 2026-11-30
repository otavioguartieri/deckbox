# PhoneBox — fork do Otávio

Fork pessoal do PhoneBox (painel de mesa no celular + agente no PC). Este arquivo diz como mudar um widget (bloco)
existente ou criar um novo, testar e levar pro celular, sem precisar redescobrir o projeto. Regras gerais do projeto:
`docs/DEVELOPMENT.md` e `CONTRIBUTING.md`.

## Repositório

- `origin` = https://github.com/otavioguartieri/phonebox (meu). `upstream` = https://github.com/ersinkoc/phonebox (oficial, só leitura).
- O histórico do meu repo é PRÓPRIO (começa num commit único, sem os commits nem os contribuidores do oficial).
  Nunca dar push de `upstream/main` nem de branch que tenha a história do oficial. Commit sem linha `Co-Authored-By`.
- Commitar e dar push só quando eu pedir.
- Trazer novidades do oficial: `git fetch upstream`, depois `git checkout upstream/main -- <pastas>` para copiar os
  arquivos (as histórias não têm relação: `pull`/`merge` não servem), e reaplicar o que for meu se um arquivo meu foi
  sobrescrito (`git diff` antes de commitar). Arquivos meus: ver "O que já foi mudado".
- `LICENSE` (MIT do autor original) fica sempre como está.

## Como o painel funciona

- O painel do celular é HTML/JS/CSS puro em `android/app/src/main/assets/www/`, **embutido no APK**: mudou JS ou CSS,
  só aparece no celular com APK novo (`scripts/dev-phone.ps1`).
- O agente do PC (`agent/PhoneBox.Agent`, .NET 10) entrega os dados e o editor de layout (Settings › Pages), e embute
  `widgets.json`, `templates.json` e uma cópia do `www/` (a prévia do editor). O agente instalado aqui é o oficial
  (0.10.3, zip em Downloads) — o editor dele não conhece opções novas do meu `widgets.json`. Rodar o agente do código
  exige o .NET 10 SDK (não instalado).
- Config do usuário: `%APPDATA%\PhoneBox\config.json` (páginas, widgets, opções). O agente relê se o arquivo mudar.
  Pode editar à mão para pôr um widget/opção que o editor oficial não oferece — SEMPRE com backup antes
  (`config.before-<motivo>-<data>.json` na mesma pasta). Um campo de opção desconhecido é mantido pelo agente e pelo editor.

## Anatomia de um widget

Um widget = 3 lugares (+ traduções):

| O quê | Onde |
|---|---|
| Código | `www/widgets/*.js` — `W.<tipo> = { needs: [...], bare?, create(box, ctx) → { update(kind), destroy?() } }` (registro em `www/registry.js`) |
| Estilo | `www/style.css` — classes com prefixo próprio do widget (ex.: `.qr-*`) |
| Catálogo (editor) | `agent/PhoneBox.Agent/widgets.json` — `type`, `category`, `name`, `icon`, `desc`, `w`/`h` padrão, `minW`/`minH`, `options` |
| Traduções | toda string do catálogo (name, desc, category, label e rótulo de choice) em TODAS as 23 línguas — `tools/dev/add-caption.py` |

- `create(box, { o })`: `box` é a caixa do widget (`.w.w-<tipo>`, já com `container-type: size`), `o` as opções do
  `widgets.json`. Devolva `update(kind)`; `kind` é um dos `needs`: `tick` (1/s), `fast`, `state`, `weather`, `quotas`,
  `work`, `procs`, `push`, `notes`. Dados em `D.<kind>` (`main.js`). Quem não precisa de 1/s refaz no tick a cada 30 s
  (molde no `quotaring`).
- Helpers do `main.js` (importe, não reescreva): `h(tag, classe, ...filhos)`, `tp()`/`tpv()`/`t()` (tradução),
  `quotaProviders()`, `quotaText(label)`, `fmtReset(ts)` (hora local + "em X"), `fmtDur(ms)`, `shortDur(ms)`,
  `paceInfo(limit)`, `ringSvg()`, `Q_STYLE` (cor/logo por provedor), `haptic()`, `toast()`. Em `widgets/helpers.js`:
  `dialEl()` (anel com valor), `every()`, `cached()`.
- Widget novo: entrada no catálogo + ícone em `main.js` (mapa de emojis por tipo, perto da linha 1821) + resumo no
  editor em `settings.html` (`case '<tipo>':`, perto da linha 1640) + contagem de widgets no `README.md` (o
  `tools/check-release.py` confere). Mudar só opção de widget existente não mexe nesses três.
- Antes de alterar ou remover algo, `grep` pelo tipo/opção no projeto todo: `Config.cs`, `settings.html`,
  `templates.json`, `tools/ui-tests/` e `agent/PhoneBox.Agent.Tests/` costumam referenciar tipos de widget.

## Responsividade e texto (obrigatório)

- O tamanho de texto do app (Aparência › tamanho do texto) multiplica AUTOMATICAMENTE todo `font-size` do `style.css`
  (`appearance.js`). Por isso: tamanhos em `px`/`cq*`, filhos em `em`. NÃO use `1em`/`em` num `font-size` com `min()`/`max()`
  no contêiner (escala duas vezes) — teto em px (ex.: `max(9px, min(16px, 6cqh, 6cqw))`).
- Layout por tamanho da PRÓPRIA caixa com `@container`. Se dentro do widget houver outro elemento com `container-type`,
  dê nome ao contêiner da caixa (`.w-<tipo> { container-name: x }` e `@container x (...)`), senão a regra consulta o
  contêiner interno.
- Grid: 12 × 6 células. No celular deitado (A55) 1 célula ≈ 55 × 50 px; em tela grande ≈ 120 × 110 px. O widget tem
  que funcionar de 1×1 até a página inteira: tamanho mínimo mostra só o essencial, largo mostra mais.
- Texto em linha: `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` + `min-width: 0` nos pais flex/grid;
  grid com uma coluna que encolhe = `grid-template-columns: minmax(0, 1fr)` (trilha automática vaza).
- Cores de tema: `var(--text)`, `--muted`, `--dim`, `--line`, `--card`. Lado: `margin-inline-*` (RTL).

## Testar

1. **Tamanhos (sempre, antes de ir pro celular):**
   `node tools/dev/widget-sizes.mjs <tipo> '<opções json>'` — monta o demo (`tools/pages/build.py` → `.ui-site/`), abre
   o painel real no Edge headless, põe o widget em 13 tamanhos (1×1 … 6×2), telas 780×360 e 1560×720, texto 100% e
   140%, e lista por caixa `ok` / `SPILL <elemento>` (texto saindo da caixa); "cut with …" é reticência, aceitável.
   Saída 0 = nada vaza. Prints em `.ui-site/shots/` — olhar com o Read. Dados de exemplo: `tools/pages/demo.js`
   (Claude: 5h 34%, semanal 52%).
2. **Ao vivo no navegador:** `python tools/demo-server.py` → http://127.0.0.1:8790/panel/ (F5 a cada mudança).
3. **Sintaxe:** `node --check` em arquivo de locale; pra `widgets/*.js` (ES module) copie como `.mjs` e rode `node --check`.
4. **Celular:** `.\scripts\dev-phone.ps1` (abaixo). Print da tela do celular sem tocar nele:
   `adb shell screencap -p /sdcard/s.png; adb pull /sdcard/s.png <arquivo>; adb shell rm /sdcard/s.png`.
   Navegar: `adb shell input tap X Y` (coordenadas da tela 2340 × 1080).
5. Suíte do projeto (Playwright em `tools/ui-tests`, `tools/check-release.py`): Playwright NÃO está instalado aqui.
   O teste `i18n-coverage` falha se faltar tradução de string do catálogo.

## Levar pro celular

- `.\scripts\dev-phone.ps1` = build do APK debug (em segundo plano) → se não há celular no adb, QR de pareamento
  (Depuração por Wi-Fi › Parear com QR code) → instala por cima → reabre o app. `-Watch` repete a cada arquivo salvo em
  `android/app/src/main`. `-Uninstall` só ao trocar a assinatura (APK oficial ↔ debug): apaga os dados do app, inclusive
  o pareamento com o PC.
- Celular: Galaxy A55 (`SM-A556E`), já pareado no adb sem fio; depuração por Wi-Fi desliga ao trocar de rede (religar).
- Toolchain: JDK 17 em `C:\Program Files\Microsoft\jdk-17.0.21.103-hotspot` (`JAVA_HOME` do sistema), Android SDK em
  `%LOCALAPPDATA%\Android\Sdk` (`ANDROID_HOME`; platform-tools, platforms;android-35, build-tools 34/35), `qrcode` do Python.
  `adb` = `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe` (não está no PATH).
- Mudou `widgets.json`/agente: só aparece no editor do PC com o agente compilado do código (ou edite o `config.json`).

## Notificação

Já existe e não depende do widget: Settings › Rules, regra `quota-above` (ou outra) com ação `notify` → toast +
vibração no celular (`handleNotify` em `main.js`). Widget não emite notificação; se precisar de gatilho novo, é regra no
agente (`RuleEngine.cs`).

## O que já foi mudado (meu)

- `quotaring` ganhou `limit: "dual"` ("Session and weekly (two rings)"): anel externo = limite de `windowSec` 18000
  (sessão 5 h), interno = 604800 (semanal), cor por uso (≥85 vermelho, ≥65 laranja, ≥40 amarelo, senão verde). Layouts:
  largo (proporção ≥ 8/5) anéis + legenda; vertical anéis + % no centro + tempo restante; mínimo (≤ 95 px) só anéis.
  Código: `singleRing`/`dualRings` em `widgets/pc.js`; CSS `.qr-*` em `style.css` (contêiner nomeado `qr`);
  `minW`/`minH` do quotaring = 1. No meu `config.json`: página `home`, widget `quotaring` em 4,3 (4×3).
- `scripts/dev-phone.ps1`, `tools/dev/widget-sizes.mjs`, `tools/dev/add-caption.py`, este arquivo.

## Armadilhas já pagas

- Traduções: os blocos de língua NÃO são ordenados e nos `locale-*.js` o dicionário fica dentro de `"strings"`.
  Inserir ao lado de uma string irmã já traduzida (o que o `add-caption.py` faz); chave e texto escapados.
- `git switch --orphan` LIMPA a árvore de trabalho (o `checkout --orphan` não).
- PowerShell: lista de 1 item volta como item solto — `@(...)` antes de indexar (`$x[0]` de string = 1ª letra).
- `sdkmanager.bat`: o `;` nos nomes de pacote quebra no cmd — passar entre aspas via `cmd /c`.
- `python -I` ignora pacotes do usuário (`pip install` sem admin cai neles).
- Edge headless com `--virtual-time-budget` trava com os timers do painel — usar CDP (como o `widget-sizes.mjs`).
- Página de contribuidores do GitHub fica em cache horas após reescrever histórico; a API já mostra o certo.
