namespace NovaResidence.Domain.Common;

/// <summary>
/// Normalizes a phone to digits in E.164 without the leading plus.
/// Ten digits are treated as a Mexican number.
/// </summary>
public static class PhoneNumbers
{
    public static bool TryNormalizeE164(string? raw, out string e164)
    {
        var digits = new string((raw ?? string.Empty).Where(char.IsDigit).ToArray());
        if (digits.Length == 10)
            digits = "52" + digits;

        if (digits.Length is >= 11 and <= 15)
        {
            e164 = digits;
            return true;
        }

        e164 = string.Empty;
        return false;
    }

    public static string Last4(string e164)
    {
        if (string.IsNullOrEmpty(e164))
            return string.Empty;
        return e164.Length <= 4 ? e164 : e164[^4..];
    }
}
