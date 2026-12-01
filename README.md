<p align="center"><img src="agent/PhoneBox.Agent/phonebox.ico" width="72" alt="Ícone do PhoneBox"></p>

<h1 align="center">CelPhoneBox</h1>

<p align="center"><b>Um celular Android antigo vira painel de mesa do computador.</b><br>
Versão própria do Otávio, feita a partir do PhoneBox, com widgets e ferramentas de desenvolvimento a mais.</p>

O painel é um **app Android** em tela cheia que conversa com um **agente** no PC (Windows). As páginas são montadas
num editor no navegador: **142 widgets**, **30 templates**, várias páginas e prévia ao vivo. Uso aqui: Galaxy A55 em
pé na mesa, ligado ao PC pela depuração sem fio do Android.

Base: [PhoneBox](https://github.com/ersinkoc/phonebox), de Ersin Koç, licença MIT (mantida em [LICENSE](LICENSE)).
Daqui em diante este repositório segue o próprio caminho; novidades do original só entram quando eu trago.

## O que esta versão tem a mais

### Anel de cota duplo (`quotaring`, limite "Session and weekly")

Dois anéis concêntricos de uso do Claude: externo = sessão de 5 horas, interno = semana. A cor muda com o uso
(verde, amarelo a partir de 40%, laranja a partir de 65%, vermelho a partir de 85%), com o tempo que falta e a hora
em que zera. Se adapta ao tamanho do bloco, de 1×1 à página inteira: largo mostra anéis e legenda, em pé mostra o % no
centro e o tempo restante, pequeno só os anéis. A notificação de cota alta é a regra `quota-above` do próprio app
(Settings › Rules), independente do widget.

### Widget Spotify (`spotify`)

A música que toca no PC, com a cara do player do Spotify:

- **Capa grande** sobre a cor média dela, nome e artista por cima, linha fina de progresso embaixo.
- **Toque no widget** mostra os controles por cima da capa: voltar, play/pause e avançar grandes, salvar na
  biblioteca, **DJ** do Spotify e volume, e a barra de posição alinhada embaixo (arraste para avançar ou voltar). Somem sozinhos em 5 s
  ou num toque fora dos botões.
- **Letra** sincronizada (LRCLIB) quando o bloco é grande e a opção está ligada; tocar numa linha pula para ela.
- Se adapta ao bloco: quadrado (capa inteira), comprido (capa à esquerda e título ao lado), em pé (capa em cima),
  pequeno (só a capa; nos controles, só os principais).

| Opção | O que faz | Padrão |
|---|---|---|
| Cover fills the whole widget | Capa cobrindo o widget inteiro, sem margem | desligado |
| Space between the cover and the edge (px) | Margem entre a capa e a borda, onde aparece a cor da faixa | 10 |
| Look up lyrics on LRCLIB | Mostra a letra quando o bloco é grande | desligado |

Precisa do Spotify conectado no agente (Settings › Control Deck › Spotify, com o seu Client ID; no painel do
desenvolvedor do Spotify basta marcar **Web API**). Limites: a conexão não lê a biblioteca, então o "salvo" (✓ verde)
vale só até a próxima música e não dá para desfavoritar; o DJ é aberto tocando a playlist dele, que a API não garante.

### Ferramentas de desenvolvimento

- **`.\build`**: compila o app e o agente, instala no celular e reinicia tudo (abaixo).
- **`tools/dev/widget-sizes.mjs`**: mostra um widget em 13 tamanhos, 2 telas e 2 tamanhos de texto, e diz o que vaza.
- **`tools/dev/add-caption.py`**: põe um texto do catálogo nas 23 línguas de uma vez.
- **[CLAUDE.md](CLAUDE.md)**: o mapa do projeto para mexer em widget (anatomia, responsividade, testes, armadilhas).

## Atualizar o celular e o agente: `.\build`

Na pasta do projeto:

```powershell
cd C:\Users\otavio.guartieri\Documents\phonebox
.\build
```

Compila o APK e o agente ao mesmo tempo, acha o celular, troca o agente do PC (o painel fica uns 2 s desconectado),
instala o app e abre. O progresso aparece em três linhas no terminal: **APK** (tarefa a tarefa do Gradle), **Agent** e
**Phone**.

| Comando | Quando usar |
|---|---|
| `.\build` | O normal: usa o último endereço do celular que funcionou |
| `.\build -Address 192.168.11.59:36385` | O PC não acha o celular sozinho: IP e porta da tela **Depuração por Wi-Fi** do celular (fica salvo) |
| `.\build -SkipAgent` | Só o celular, sem mexer no agente |
| `.\build -Watch` | Repete a cada arquivo salvo em `android\app\src\main` |
| `.\build -Uninstall` | Só ao trocar entre APK oficial e o meu (assinaturas diferentes): apaga os dados do app, inclusive o pareamento |

**Celular:** Opções do desenvolvedor › **Depuração por Wi-Fi** ligada. O script tenta, nessa ordem: o último endereço
salvo, um celular já pareado anunciado na rede (15 s) e, por último, um QR para **Parear dispositivo com código QR**.
Aqui o PC está no cabo numa rede marcada como Pública, que bloqueia a descoberta automática: use `-Address`. A porta
muda toda vez que a depuração sem fio é religada.

**Agente:** roda de `agent\PhoneBox.Agent\bin\Release\net10.0-windows10.0.19041.0\PhoneBoxAgent.exe` e o editor fica em
<http://127.0.0.1:8765>. Não aceite a atualização do PhoneBox original que aparece no status do painel: ela troca esta
versão pela oficial. Log do agente: `%LOCALAPPDATA%\PhoneBox\agent.log`.

## Preparar uma máquina nova

| Ferramenta | Onde |
|---|---|
| JDK 17 | `C:\Program Files\Microsoft\jdk-17.0.21.103-hotspot` (`JAVA_HOME`) |
| Android SDK (platform-tools, platforms;android-35, build-tools 34 e 35) | `%LOCALAPPDATA%\Android\Sdk` (`ANDROID_HOME`) |
| .NET 10 SDK | `winget install Microsoft.DotNet.SDK.10` (`C:\Program Files\dotnet\dotnet.exe`) |
| Python 3 + `pip install qrcode` | QR de pareamento e ferramentas de teste |
| Node 22+ e Edge ou Chrome | `widget-sizes.mjs` |

Depois: `.\build` com o celular ligado na depuração sem fio.

## Ver sem o celular

```powershell
python tools/demo-server.py
```

Painel com dados de exemplo em <http://127.0.0.1:8790/panel/> e editor em <http://127.0.0.1:8790/settings/>.

## Estrutura

| Pasta | O que tem |
|---|---|
| `android/app/src/main/assets/www/` | O painel (HTML/JS/CSS) que vai dentro do APK; widgets em `widgets/*.js`, estilo em `style.css` |
| `agent/PhoneBox.Agent/` | O agente do PC (.NET 10): dados, integrações (Spotify etc.), editor; catálogo de widgets em `widgets.json` |
| `scripts/` | `dev-phone.ps1` (o que o `build.cmd` chama) e scripts de instalação |
| `tools/` | Demo, testes de interface e as ferramentas de `tools/dev/` |
| `docs/` | Documentação do PhoneBox original (instalação, guia, Control Deck), ainda válida para o que não mudou |

## Licença

[MIT](LICENSE), do PhoneBox original.
