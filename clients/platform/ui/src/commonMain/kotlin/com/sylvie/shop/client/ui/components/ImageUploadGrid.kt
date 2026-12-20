package com.sylvie.shop.client.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.sylvie.shop.client.ui.theme.SylvieColors

/**
 * 图片上传九宫格（展示层组件）：已上传图片缩略图 + 删除按钮 + 添加入口 + 上传中状态。
 * 选图与上传逻辑由各业务模块的 ViewModel 经 FileUploader 完成。
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ImageUploadGrid(
    images: List<String>,
    maxCount: Int,
    uploading: Boolean,
    onAdd: () -> Unit,
    onRemove: (Int) -> Unit,
    modifier: Modifier = Modifier,
    cellSize: Dp = 84.dp,
    onPreview: ((String) -> Unit)? = null,
) {
    val canAdd = !uploading && images.size < maxCount
    FlowRow(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        images.forEachIndexed { index, url ->
            Box(
                modifier = Modifier
                    .size(cellSize)
                    .clip(RoundedCornerShape(10.dp))
                    .background(SylvieColors.surfaceMuted)
                    .clickable(enabled = onPreview != null, role = Role.Image) { onPreview?.invoke(url) },
            ) {
                SylvieImage(
                    url = url,
                    contentDescription = "已上传图片",
                    modifier = Modifier.fillMaxSize(),
                    cornerRadius = 10.dp,
                    contentScale = ContentScale.Crop,
                )
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(4.dp)
                        .size(20.dp)
                        .clip(CircleShape)
                        .background(Color(0x99000000))
                        .clickable(enabled = !uploading, role = Role.Button) { onRemove(index) }
                        .pointerHoverIcon(PointerIcon.Hand),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Default.Close, contentDescription = "删除图片", tint = Color.White, modifier = Modifier.size(12.dp))
                }
            }
        }
        if (images.size < maxCount) {
            Box(
                modifier = Modifier
                    .size(cellSize)
                    .clip(RoundedCornerShape(10.dp))
                    .background(SylvieColors.ink50)
                    .border(1.dp, SylvieColors.borderStrong, RoundedCornerShape(10.dp))
                    .clickable(enabled = canAdd, role = Role.Button, onClick = onAdd)
                    .then(if (canAdd) Modifier.pointerHoverIcon(PointerIcon.Hand) else Modifier),
                contentAlignment = Alignment.Center,
            ) {
                if (uploading) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = SylvieColors.brand500)
                } else {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Default.Add, contentDescription = "添加图片", tint = SylvieColors.textMuted, modifier = Modifier.size(22.dp))
                        Text("${images.size}/$maxCount", fontSize = 10.sp, color = SylvieColors.textMuted, modifier = Modifier.padding(top = 2.dp))
                    }
                }
            }
        }
    }
}

/** 图片大图预览弹窗。 */
@Composable
fun ImagePreviewDialog(
    url: String,
    onDismiss: () -> Unit,
) {
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = SylvieColors.surface,
            shadowElevation = 16.dp,
            modifier = Modifier.widthIn(max = 640.dp),
        ) {
            Column(modifier = Modifier.padding(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("图片预览", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = SylvieColors.text, modifier = Modifier.weight(1f))
                    SylvieIconButton(icon = Icons.Default.Close, contentDescription = "关闭", onClick = onDismiss, size = 32.dp, tint = SylvieColors.textSecondary)
                }
                Spacer(Modifier.height(8.dp))
                SylvieImage(
                    url = url,
                    contentDescription = "图片预览",
                    modifier = Modifier.fillMaxWidth().aspectRatio(1f),
                    contentScale = ContentScale.Fit,
                    cornerRadius = 10.dp,
                )
            }
        }
    }
}

/** 只读图片缩略图网格（售后凭证、评价晒图展示），点击可预览。 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ImageThumbGrid(
    images: List<String>,
    modifier: Modifier = Modifier,
    cellSize: Dp = 84.dp,
    onPreview: ((String) -> Unit)? = null,
) {
    if (images.isEmpty()) return
    FlowRow(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        images.forEach { url ->
            SylvieImage(
                url = url,
                contentDescription = "图片",
                modifier = Modifier
                    .size(cellSize)
                    .clip(RoundedCornerShape(10.dp))
                    .then(
                        if (onPreview != null) {
                            Modifier.clickable(role = Role.Image) { onPreview(url) }.pointerHoverIcon(PointerIcon.Hand)
                        } else {
                            Modifier
                        },
                    ),
                cornerRadius = 10.dp,
                contentScale = ContentScale.Crop,
            )
        }
    }
}
