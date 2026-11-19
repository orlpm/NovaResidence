using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace NovaResidence.Api.Controllers;

[ApiController]
[Authorize(Roles = "superadmin")]
[Route("api/[controller]")]
public class SeedDataController : ControllerBase
{
    /// <summary>
    /// Legacy development seed endpoint. Disabled so it cannot create data in production.
    /// </summary>
    [HttpPost("create-test-data")]
    public IActionResult CreateTestData()
    {
        return NotFound();
    }
}
