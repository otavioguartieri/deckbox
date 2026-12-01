namespace PhoneBox.Agent;

/// <summary>
/// The player name Now playing shows (and the lyrics widget's per-player timing offset matches on). Kept apart from
/// the Windows MediaMonitor so it compiles, and is tested, on every platform.
/// </summary>
internal static class MediaAppName
{
    /// <summary>A friendly name for well-known players; anything else is the app's ID without its last dotted part.</summary>
    internal static string Friendly(string id)
    {
        var l = id.ToLowerInvariant();
        if (l.Contains("applemusic")) return "Apple Music"; // AppleInc.AppleMusicWin_…!App, otherwise reported as "AppleInc"
        if (l.Contains("spotify")) return "Spotify";
        if (l.Contains("youtubemusic") || l.Contains("youtube music")) return "YouTube Music"; // an installed web app
        if (l.Contains("youtube")) return "YouTube";
        if (l.Contains("twitch")) return "Twitch";
        if (l.Contains("soundcloud")) return "SoundCloud";
        if (l.Contains("tidal")) return "Tidal";
        if (l.Contains("deezer")) return "Deezer";
        if (l.Contains("chrome")) return "Chrome";
        if (l.Contains("firefox") || l.Contains("308046b0af4a39cb")) return "Firefox";
        if (l.Contains("msedge")) return "Edge";
        if (l.Contains("brave")) return "Brave";
        if (l.Contains("vivaldi")) return "Vivaldi";
        if (l.Contains("opera")) return "Opera";
        if (l.Contains("zune") || l.Contains("media")) return "Media Player";
        if (l.Contains("vlc")) return "VLC";
        return Path.GetFileNameWithoutExtension(id.Split('!')[0]);
    }
}
