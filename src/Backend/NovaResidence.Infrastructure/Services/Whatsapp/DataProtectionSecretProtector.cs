using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;
using NovaResidence.Application.Common.Interfaces;

namespace NovaResidence.Infrastructure.Services.Whatsapp;

public sealed class DataProtectionSecretProtector : ISecretProtector
{
    private readonly IDataProtector _protector;

    public DataProtectionSecretProtector(IDataProtectionProvider provider)
    {
        _protector = provider.CreateProtector("DomusCond.WhatsappSession.v1");
    }

    public string Protect(string plaintext) => _protector.Protect(plaintext);

    public bool TryUnprotect(string protectedText, out string plaintext)
    {
        try
        {
            plaintext = _protector.Unprotect(protectedText);
            return !string.IsNullOrEmpty(plaintext);
        }
        catch (CryptographicException)
        {
            plaintext = string.Empty;
            return false;
        }
    }
}
