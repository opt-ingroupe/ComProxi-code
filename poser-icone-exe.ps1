# =====================================================================
# Pose un fichier .ico dans les ressources d'un executable Windows.
#
# POURQUOI CE SCRIPT EXISTE : electron-builder ne peut pas poser l'icone
# sur ComProxi.exe, parce que "signAndEditExecutable" est a false - un
# reglage pose pour contourner un plantage de fabrication, et qui coupe
# AUSSI l'edition de l'executable. Ce script fait le geste manquant sans
# toucher a ce reglage, sans rien telecharger et sans droit
# administrateur : il emploie les API de Windows elles-memes.
#
# Usage : .\poser-icone-exe.ps1 -Exe <chemin.exe> -Ico <chemin.ico>
#         .\poser-icone-exe.ps1 -Exe <chemin.exe> -Inspecter
# =====================================================================
param(
  [Parameter(Mandatory = $true)][string]$Exe,
  [string]$Ico,
  [switch]$Inspecter
)

$source = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

public static class ResIcon
{
    const int RT_ICON = 3;
    const int RT_GROUP_ICON = 14;
    const uint LOAD_LIBRARY_AS_DATAFILE = 0x2;

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr LoadLibraryEx(string f, IntPtr h, uint flags);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool FreeLibrary(IntPtr h);

    delegate bool EnumResNameProc(IntPtr hModule, IntPtr type, IntPtr name, IntPtr lParam);
    delegate bool EnumResLangProc(IntPtr hModule, IntPtr type, IntPtr name, ushort lang, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EnumResourceNames(IntPtr h, IntPtr type, EnumResNameProc cb, IntPtr p);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EnumResourceLanguages(IntPtr h, IntPtr type, IntPtr name, EnumResLangProc cb, IntPtr p);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr BeginUpdateResource(string f, bool deleteAll);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, uint cb);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EndUpdateResource(IntPtr h, bool discard);

    // Ce qu'on a trouve dans l'executable avant de le toucher.
    public class Etat
    {
        public List<int> Groupes = new List<int>();
        public List<int> Icones  = new List<int>();
        public ushort Langue = 1033;
        public bool LangueTrouvee = false;
    }

    public static Etat Inspecter(string exe)
    {
        var e = new Etat();
        IntPtr h = LoadLibraryEx(exe, IntPtr.Zero, LOAD_LIBRARY_AS_DATAFILE);
        if (h == IntPtr.Zero) throw new Exception("Lecture impossible : " + Marshal.GetLastWin32Error());
        try
        {
            EnumResourceNames(h, (IntPtr)RT_GROUP_ICON, (m, t, n, p) => {
                if ((long)n >> 16 == 0) e.Groupes.Add((int)n);
                return true;
            }, IntPtr.Zero);

            EnumResourceNames(h, (IntPtr)RT_ICON, (m, t, n, p) => {
                if ((long)n >> 16 == 0) e.Icones.Add((int)n);
                return true;
            }, IntPtr.Zero);

            // La langue des ressources existantes : on ecrira dans la MEME,
            // sinon Windows se retrouve avec deux jeux et choisit tout seul.
            if (e.Groupes.Count > 0)
            {
                EnumResourceLanguages(h, (IntPtr)RT_GROUP_ICON, (IntPtr)e.Groupes[0], (m, t, n, l, p) => {
                    e.Langue = l; e.LangueTrouvee = true; return false;
                }, IntPtr.Zero);
            }
        }
        finally { FreeLibrary(h); }
        return e;
    }

    public static string Poser(string exe, string ico)
    {
        var etat = Inspecter(exe);
        byte[] brut = File.ReadAllBytes(ico);
        if (brut.Length < 6 || BitConverter.ToUInt16(brut, 2) != 1)
            throw new Exception("Ce fichier n'est pas une icone Windows.");
        int n = BitConverter.ToUInt16(brut, 4);

        // Le repertoire de groupe (GRPICONDIR) : 6 octets d'entete,
        // puis 14 par image - la meme description que dans le .ico,
        // sauf que l'offset du fichier devient un IDENTIFIANT de ressource.
        byte[] groupe = new byte[6 + 14 * n];
        Buffer.BlockCopy(brut, 0, groupe, 0, 6);
        var images = new List<byte[]>();

        for (int i = 0; i < n; i++)
        {
            int o = 6 + i * 16;   // entree dans le .ico
            int g = 6 + i * 14;   // entree dans le groupe
            Buffer.BlockCopy(brut, o, groupe, g, 8);           // dimensions, plans, bits
            int taille = BitConverter.ToInt32(brut, o + 8);
            int offset = BitConverter.ToInt32(brut, o + 12);
            Buffer.BlockCopy(BitConverter.GetBytes(taille), 0, groupe, g + 8, 4);
            Buffer.BlockCopy(BitConverter.GetBytes((ushort)(i + 1)), 0, groupe, g + 12, 2);
            byte[] img = new byte[taille];
            Buffer.BlockCopy(brut, offset, img, 0, taille);
            images.Add(img);
        }

        IntPtr h = BeginUpdateResource(exe, false);
        if (h == IntPtr.Zero) throw new Exception("Ecriture refusee (fichier verrouille ?) : " + Marshal.GetLastWin32Error());

        // 1. on retire les icones deja presentes, sinon les anciennes
        //    d'Electron resteraient orphelines dans le fichier
        foreach (int id in etat.Icones)
            UpdateResource(h, (IntPtr)RT_ICON, (IntPtr)id, etat.Langue, null, 0);

        // 2. on pose les nouvelles images
        for (int i = 0; i < n; i++)
            if (!UpdateResource(h, (IntPtr)RT_ICON, (IntPtr)(i + 1), etat.Langue, images[i], (uint)images[i].Length))
                throw new Exception("Ecriture de l'image " + (i + 1) + " refusee.");

        // 3. on pose le repertoire, sous l'identifiant du groupe existant
        int idGroupe = etat.Groupes.Count > 0 ? etat.Groupes[0] : 1;
        if (!UpdateResource(h, (IntPtr)RT_GROUP_ICON, (IntPtr)idGroupe, etat.Langue, groupe, (uint)groupe.Length))
            throw new Exception("Ecriture du repertoire d'icones refusee.");

        if (!EndUpdateResource(h, false))
            throw new Exception("Validation refusee : " + Marshal.GetLastWin32Error());

        return n + " images posees, groupe " + idGroupe + ", langue " + etat.Langue
             + " (avant : " + etat.Icones.Count + " images, groupes [" + string.Join(",", etat.Groupes) + "])";
    }
}
'@

if (-not ([System.Management.Automation.PSTypeName]'ResIcon').Type) {
    Add-Type -TypeDefinition $source -Language CSharp
}

$Exe = (Resolve-Path $Exe).Path

if ($Inspecter) {
    $e = [ResIcon]::Inspecter($Exe)
    Write-Output ("Groupes d'icones : [" + ($e.Groupes -join ", ") + "]")
    Write-Output ("Images d'icone   : " + $e.Icones.Count + " -> [" + ($e.Icones -join ", ") + "]")
    Write-Output ("Langue           : " + $e.Langue + $(if ($e.LangueTrouvee) { "" } else { " (par defaut, aucune trouvee)" }))
    return
}

if (-not $Ico) { throw "Il manque -Ico" }
$Ico = (Resolve-Path $Ico).Path
Write-Output ([ResIcon]::Poser($Exe, $Ico))
