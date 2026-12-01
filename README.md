<p align="center"><img src="agent/PhoneBox.Agent/phonebox.ico" width="72" alt="Ícone"></p>

<h1 align="center">Deckbox</h1>

<p align="center"><b>Meu celular Android antigo virou painel de mesa do computador.</b></p>

## O que é

Um app Android em tela cheia, que fica em pé na mesa, e um agente que roda no PC (Windows). O agente manda os dados
para o celular; as telas são montadas num editor no navegador, com widgets de relógio, clima, música, uso do Claude,
status do PC e outros: **142 widgets** e **30 templates**.

Meu uso: Galaxy A55 ligado ao PC pela depuração sem fio.

Feito a partir do [PhoneBox](https://github.com/ersinkoc/phonebox) (Ersin Koç, MIT), que segue o próprio caminho.

## O que tem de meu

- **Anel de cota duplo** (`quotaring`): dois anéis com o uso do Claude, externo = sessão de 5 h, interno = semana.
- **Media player** (`spotify`): o que toca no PC, de qualquer origem (Spotify, YouTube, Twitch, Apple Music, SoundCloud,
  VLC...), com capa grande, controles ao tocar, volume, letra sincronizada e o logo da origem no canto. Em "Source logo"
  dá para escolher o logo (o navegador não diz qual site toca, então no automático ele mostra uma nota musical). Salvar
  na biblioteca e DJ só aparecem no Spotify, e precisam dele conectado no agente (Settings › Control Deck › Spotify).
- **`.\build`**: compila o app e o agente, instala no celular e reinicia tudo, num comando só.

## Como usar, do zero

### 1. Instalar no PC

| Ferramenta | Instalação |
|---|---|
| JDK 17 | Microsoft OpenJDK 17, com `JAVA_HOME` apontando para ele |
| Android SDK | platform-tools, `platforms;android-35`, build-tools 34 e 35, com `ANDROID_HOME` apontando para ele |
| .NET 10 SDK | `winget install Microsoft.DotNet.SDK.10` |
| Python 3 | depois `pip install qrcode` |
| Node 22+ e Edge ou Chrome | só para as ferramentas de teste |

### 2. Baixar o projeto

```powershell
git clone https://github.com/otavioguartieri/deckbox
cd deckbox
```

### 3. Preparar o celular

1. Ative as **Opções do desenvolvedor** (toque 7 vezes no número da versão).
2. Ligue a **Depuração por Wi-Fi**, com o celular na mesma rede do PC.

### 4. Compilar e instalar

```powershell
.\build
```

Compila o app e o agente, acha o celular, instala e abre. Se o PC não achar o celular sozinho, passe o endereço que
aparece na tela **Depuração por Wi-Fi** (ele fica salvo):

```powershell
.\build -Address 192.168.0.10:36385
```

A porta muda toda vez que a depuração sem fio é religada. Na primeira vez, sem endereço, o script mostra um QR para
usar em **Parear dispositivo com código QR**.

### 5. Montar o painel

Com o agente rodando, abra o editor em <http://127.0.0.1:8765>, escolha um template e arraste os widgets. As mudanças
aparecem no celular na hora.

## Atualizar depois

Mexeu no código? Rode `.\build` de novo.

| Comando | Para quê |
|---|---|
| `.\build` | O normal |
| `.\build -SkipAgent` | Só o celular |
| `.\build -Watch` | Repete a cada arquivo salvo |
| `.\build -Uninstall` | Só ao trocar entre o APK oficial e o meu: apaga os dados do app, inclusive o pareamento |

Não aceite a atualização do PhoneBox original que aparece no status do painel: ela troca esta versão pela oficial.

## Testar sem o celular

```powershell
python tools/demo-server.py
```

Painel de exemplo em <http://127.0.0.1:8790/panel/> e editor em <http://127.0.0.1:8790/settings/>.

## Mais

- [CLAUDE.md](CLAUDE.md): mapa do projeto para criar ou mudar widgets.
- [docs/GUIDE.md](docs/GUIDE.md): guia completo do PhoneBox original, válido no que não mudou.
- [CONTRIBUTING.md](CONTRIBUTING.md): regras para contribuir (em inglês, herdadas do original).
- [SECURITY.md](SECURITY.md): como reportar uma vulnerabilidade (em inglês).
- Log do agente: `%LOCALAPPDATA%\PhoneBox\agent.log`.

## Licença

[MIT](LICENSE). O código original é do PhoneBox (© Ersin Koç), e a licença exige manter o aviso dele.
