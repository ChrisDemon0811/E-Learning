import logging
from collections.abc import Mapping

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse

from app.schemas.common import ErrorBody, ErrorDetail, ErrorResponse

logger = logging.getLogger("app.errors")


class DependencyUnavailable(Exception):
    """A dependency failed; intentionally contains no upstream response or credentials."""


class AccessDenied(Exception):
    def __init__(self, code: str = "UNAUTHENTICATED", status: int = 401) -> None:
        self.code = code
        self.status = status


ADMIN_ERRORS = {
    "USER_NOT_FOUND": (404, "Không tìm thấy người dùng."),
    "CATEGORY_NOT_FOUND": (404, "Không tìm thấy danh mục. Hãy tải lại danh sách."),
    "STALE_USER": (409, "Thông tin quyền đã thay đổi. Hãy tải lại hồ sơ trước khi lưu."),
    "LAST_ACTIVE_ADMIN": (409, "Không thể khóa hoặc hạ quyền Admin hoạt động cuối cùng."),
    "SELF_ACCESS_CHANGE": (
        409,
        "Bạn không thể thay đổi vai trò hoặc khóa chính tài khoản đang dùng.",
    ),
    "ROLE_IN_USE": (
        409,
        "Không thể đổi vai trò vì tài khoản đang có dữ liệu học tập hoặc giảng dạy liên quan.",
    ),
    "DUPLICATE_CATEGORY": (409, "Tên này đã tồn tại. Vui lòng chọn tên khác."),
    "CATEGORY_IN_USE": (
        409,
        "Danh mục đang được khóa học hoặc dữ liệu liên quan sử dụng. Không thể xóa.",
    ),
    "INVALID_OPERATION": (422, "Dữ liệu thao tác không hợp lệ."),
    "MIGRATION_REQUIRED": (503, "Chức năng quản trị chưa được cấu hình đầy đủ trên database."),
}


class AdminOperationError(Exception):
    def __init__(self, code: str) -> None:
        self.code = code


COURSE_ERRORS = {
    "CURRICULUM_NOT_FOUND": (404, "Không tìm thấy nội dung thuộc khóa học này."),
    "PREREQUISITE_CYCLE": (
        409,
        "Quan hệ tiên quyết tạo chu trình. Hãy chọn lại chủ đề cần học trước.",
    ),
    "CURRICULUM_SCOPE": (409, "Chương, chủ đề hoặc danh sách thứ tự không đúng phạm vi khóa học."),
    "LESSON_HISTORY": (
        409,
        "Bài học đã có lịch sử học tập hoặc lộ trình. Hãy tạo bài học mới thay vì sửa nội dung.",
    ),
    "STALE_CURRICULUM": (409, "Cấu trúc khóa học đã thay đổi. Hãy tải lại trước khi lưu."),
    "INVALID_CURRICULUM": (422, "Nội dung, thời lượng, URL hoặc quan hệ bài học chưa hợp lệ."),
    "CURRICULUM_IN_USE": (
        409,
        "Nội dung đang có tham chiếu. Không thể xóa chương, chủ đề hoặc bài học này.",
    ),
    "DUPLICATE_TOPIC": (409, "Tên chủ đề đã tồn tại trong chương này."),
    "CURRICULUM_MIGRATION_REQUIRED": (
        503,
        "Database chưa có đầy đủ RPC quản lý nội dung khóa học.",
    ),
    "COURSE_NOT_FOUND": (404, "Không tìm thấy khóa học thuộc quyền quản lý của bạn."),
    "STALE_COURSE": (409, "Khóa học đã thay đổi. Hãy tải lại trước khi lưu hoặc đổi trạng thái."),
    "COURSE_NOT_DELETABLE": (
        409,
        "Chỉ có thể xóa khóa học nháp chưa có dữ liệu học tập phụ thuộc.",
    ),
    "COURSE_CANNOT_DRAFT": (409, "Khóa học đã xuất bản hoặc ẩn không thể chuyển lại thành nháp."),
    "COURSE_CONTENT_REQUIRED": (
        409,
        "Cần có mô tả và ít nhất một bài học trong chương trước khi xuất bản.",
    ),
    "COURSE_CATEGORY_UNAVAILABLE": (
        409,
        "Lĩnh vực hoặc thẻ không còn tồn tại. Hãy tải lại danh mục.",
    ),
    "COURSE_DEPENDENCIES": (409, "Khóa học đang có dữ liệu phụ thuộc. Hãy sử dụng trạng thái ẩn."),
    "INVALID_COURSE": (422, "Thông tin khóa học hoặc URL ảnh bìa chưa hợp lệ."),
    "COURSE_MIGRATION_REQUIRED": (503, "Database chưa có đầy đủ RPC quản lý khóa học."),
}


class CourseOperationError(Exception):
    def __init__(self, code: str) -> None:
        self.code = code


def error_response(
    request_id: str,
    status: int,
    code: str,
    message: str,
    details: list[ErrorDetail] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    body = ErrorResponse(
        error=ErrorBody(code=code, message=message, details=details or [], request_id=request_id)
    )
    return JSONResponse(body.model_dump(), status_code=status, headers=headers)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(CourseOperationError)
    async def course_error(request: Request, exc: CourseOperationError) -> JSONResponse:
        status, message = COURSE_ERRORS[exc.code]
        return error_response(
            request.state.request_id,
            status,
            exc.code,
            message,
            headers={"Cache-Control": "no-store"},
        )

    @app.exception_handler(AdminOperationError)
    async def admin_error(request: Request, exc: AdminOperationError) -> JSONResponse:
        status, message = ADMIN_ERRORS[exc.code]
        return error_response(
            request.state.request_id,
            status,
            exc.code,
            message,
            headers={"Cache-Control": "no-store"},
        )

    @app.exception_handler(AccessDenied)
    async def access_error(request: Request, exc: AccessDenied) -> JSONResponse:
        messages = {
            "UNAUTHENTICATED": "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
            "ACCOUNT_LOCKED": "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
            "FORBIDDEN": "Bạn không có quyền truy cập khu vực này.",
            "PROFILE_UNAVAILABLE": "Hồ sơ tài khoản chưa sẵn sàng.",
        }
        headers = {"Cache-Control": "no-store"}
        if exc.status == 401:
            headers["WWW-Authenticate"] = "Bearer"
        return error_response(
            request.state.request_id, exc.status, exc.code, messages[exc.code], headers=headers
        )

    @app.exception_handler(DependencyUnavailable)
    async def dependency_error(request: Request, exc: DependencyUnavailable) -> JSONResponse:
        return error_response(
            request.state.request_id,
            503,
            "DEPENDENCY_UNAVAILABLE",
            "Dịch vụ dữ liệu chưa sẵn sàng.",
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Pydantic's input, ctx and msg can contain submitted secrets; omit them.
        details = [
            ErrorDetail(location=list(item["loc"]), type=item["type"]) for item in exc.errors()
        ]
        return error_response(
            request.state.request_id, 422, "VALIDATION_ERROR", "Dữ liệu không hợp lệ.", details
        )

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        messages = {
            404: ("NOT_FOUND", "Không tìm thấy tài nguyên."),
            405: ("METHOD_NOT_ALLOWED", "Phương thức không được hỗ trợ."),
        }
        code, message = messages.get(exc.status_code, ("HTTP_ERROR", "Yêu cầu không thành công."))
        return error_response(
            request.state.request_id, exc.status_code, code, message, headers=exc.headers
        )
