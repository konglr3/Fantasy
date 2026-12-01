using Fantasy.ProtocolExport.Models;
using Scriban;

namespace Fantasy.ProtocolExport;

public static class TemplateHelper
{
    private const string TemplateDirectoryName = "Templates";

    private static readonly Dictionary<string, LanguageCapability> Languages = new(StringComparer.OrdinalIgnoreCase)
    {
        ["cs"] = new LanguageCapability(".cs", SupportsClient: true, SupportsServer: true),
        ["ts"] = new LanguageCapability(".ts", SupportsClient: true, SupportsServer: false),
    };

    public sealed record LanguageCapability(string Extension, bool SupportsClient, bool SupportsServer);

    public static string GetFileExtension(string language)
    {
        if (Languages.TryGetValue(language, out var capability))
        {
            return capability.Extension;
        }

        return $".{language.Trim().ToLowerInvariant()}";
    }

    public static void ValidateDestination(string language, Destination destination)
    {
        if (!Languages.TryGetValue(language, out var capability))
        {
            // 未知语言仍允许：只要 Templates/<language>/ 下有所需模板即可。
            return;
        }

        if (destination == Destination.Client && !capability.SupportsClient)
        {
            throw new ArgumentException($"语言 '{language}' 不支持客户端导出。");
        }

        if (destination == Destination.Server && !capability.SupportsServer)
        {
            throw new ArgumentException($"语言 '{language}' 目前只支持客户端导出（例如 Laya TypeScript），请使用 c:{language}=...。");
        }
    }

    public static void ValidateTemplate(string language, bool includeInner = false)
    {
        // 只校验实际会渲染的模板：客户端不需要 roaming_type / inner_message。
        var templates = new List<string> { "opcode.sbn", "enum.sbn", "outer_message.sbn" };
        if (!includeInner)
        {
            templates.Add("outer_helper.sbn");
        }
        else
        {
            templates.Add("inner_message.sbn");
            templates.Add("roaming_type.sbn");
        }

        foreach (var templateName in templates)
        {
            var templatePath = GetTemplatePath(language, templateName);
            if (!File.Exists(templatePath))
            {
                throw new FileNotFoundException($"模板文件 '{templatePath}' 不存在。", templatePath);
            }
        }
    }
    
    public static string RenderTemplate<TModel>(string language, string templateName, TModel model)
    {
        var templatePath = GetTemplatePath(language, templateName);
        if (!File.Exists(templatePath))
        {
            throw new FileNotFoundException($"Scriban template was not found: {templatePath}", templatePath);
        }

        var template = Template.Parse(File.ReadAllText(templatePath), templatePath);
        if (template.HasErrors)
        {
            throw new InvalidOperationException(
                $"Failed to parse Scriban template '{templatePath}':{Environment.NewLine}{string.Join(Environment.NewLine, template.Messages)}");
        }

        return template.Render(model);
    }

    public static string GetTemplatesRoot()
    {
        foreach (var candidate in EnumerateTemplateRoots())
        {
            if (Directory.Exists(candidate))
            {
                return candidate;
            }
        }

        throw new DirectoryNotFoundException($"模板目录 '{TemplateDirectoryName}' 不存在。");
    }

    private static IEnumerable<string> EnumerateTemplateRoots()
    {
        yield return Path.Combine(AppContext.BaseDirectory, TemplateDirectoryName);

        var assemblyDirectory = Path.GetDirectoryName(typeof(TemplateHelper).Assembly.Location);
        if (!string.IsNullOrWhiteSpace(assemblyDirectory))
        {
            yield return Path.Combine(assemblyDirectory, TemplateDirectoryName);
        }
    }

    private static string GetTemplatePath(string language, string templateName)
    {
        if (Path.GetFileName(templateName) != templateName)
        {
            throw new ArgumentException("模板名称只能是文件名，不能包含目录。", nameof(templateName));
        }

        var templatesRoot = GetTemplatesRoot();
        var languageDirectory = Directory.EnumerateDirectories(templatesRoot)
            .FirstOrDefault(directory => string.Equals(
                Path.GetFileName(directory), language, StringComparison.OrdinalIgnoreCase));
        if (languageDirectory == null)
        {
            throw new DirectoryNotFoundException($"语言 '{language}' 的模板目录不存在：'{Path.Combine(templatesRoot, language)}'。");
        }

        return Path.Combine(languageDirectory, templateName);
    }
}
