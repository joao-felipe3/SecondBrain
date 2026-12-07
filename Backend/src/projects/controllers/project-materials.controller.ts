import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from '../projects.service';
import {
  MAX_MATERIAL_BYTES,
  ProjectMaterialsService,
} from '../services/materials/project-materials.service';
import { MaterialKind } from '../schemas/project-material.schema';

const KINDS: MaterialKind[] = ['aula', 'prova', 'outro'];

@ApiTags('project-materials')
@Controller('projects/:id/materials')
export class ProjectMaterialsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly materials: ProjectMaterialsService,
  ) {}

  private async assertProject(id: string) {
    const project = await this.projects.findOne(id);
    if (!project) throw new NotFoundException('Project not found');
  }

  @Get()
  @ApiOperation({ summary: 'List the materials uploaded to a project' })
  async list(@Param('id') id: string) {
    await this.assertProject(id);
    return this.materials.list(id);
  }

  @Post()
  @ApiOperation({ summary: 'Upload a PDF/TXT/MD material; the text is extracted locally' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_MATERIAL_BYTES } }))
  async upload(
    @Param('id') id: string,
    @UploadedFile()
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer } | undefined,
    @Body('kind') kind?: string,
  ) {
    await this.assertProject(id);
    if (!file) throw new BadRequestException('Envie o arquivo no campo "file".');
    const safeKind = KINDS.includes(kind as MaterialKind) ? (kind as MaterialKind) : 'outro';
    return this.materials.add(id, file, safeKind);
  }

  @Delete(':materialId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a material and its indexed text' })
  async remove(@Param('id') id: string, @Param('materialId') materialId: string) {
    await this.assertProject(id);
    await this.materials.remove(id, materialId);
  }
}
